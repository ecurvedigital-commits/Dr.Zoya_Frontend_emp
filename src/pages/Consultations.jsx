import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { consultationsApi } from "../api/services";
import { errorMessage } from "../api/axios";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import PatientAutocomplete from "../components/PatientAutocomplete";
import { ErrorState, Spinner } from "../components/Loader";
import { dateKey, formatMoney, pad } from "../utils/attendance";

const PAYMENT_OPTIONS = [
  { key: "upi_qr", label: "UPI / Dynamic QR" },
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
  { key: "none", label: "Collect Later (Pending)" },
];

const COLLECT_METHODS = [
  { key: "upi_qr", label: "UPI / Dynamic QR" },
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
];

const STATUS_STYLE = {
  pending: { label: "Pending", cls: "bg-amber-50 text-amber-700" },
  in_progress: { label: "In Progress", cls: "bg-indigo-50 text-indigo-700" },
  completed: { label: "Completed", cls: "bg-emerald-50 text-emerald-700" },
  cancelled: { label: "Cancelled", cls: "bg-rose-50 text-rose-700" },
};

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function clinicNowHHmm() {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function buildClientUpiUri({ upiId, merchantName, amount, note }) {
  if (!upiId || !(amount > 0)) return "";
  const params = new URLSearchParams({
    pa: String(upiId).trim(),
    pn: String(merchantName || "DNA Skin & Dental Clinic").trim(),
    am: Number(amount).toFixed(2),
    cu: "INR",
    tn: String(note || "Clinic Consultation").slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

function useQrDataUrl(upiUri) {
  const [qrState, setQrState] = useState({ uri: "", url: "" });
  useEffect(() => {
    if (!upiUri) return;
    let cancelled = false;
    QRCode.toDataURL(upiUri, { width: 176, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrState({ uri: upiUri, url });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [upiUri]);
  return upiUri && qrState.uri === upiUri ? qrState.url : "";
}

function ConsultationReceiptModal({ consultation, onClose }) {
  const qrUrl = useQrDataUrl(consultation?.upiUri || "");
  if (!consultation) return null;

  return (
    <Modal open onClose={onClose} label="Consultation Receipt">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 bg-emerald-50/70 px-6 py-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              {consultation.paymentStatus === "paid" ? "Consultation Recorded & Paid" : "Consultation Saved"}
            </p>
            <h3 className="mt-0.5 font-mono text-xl font-extrabold text-slate-900">{consultation.consultationNumber}</h3>
            <p className="text-xs text-slate-500">
              {consultation.patientName} · {consultation.doctorName} · {consultation.consultationDate} ({consultation.startTime})
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Consultation Fee</span>
              <span className="font-bold tabular-nums">{formatMoney(consultation.consultationFee)}</span>
            </div>
            {consultation.clinicFeeEnabled && (
              <div className="flex justify-between">
                <span className="text-slate-500">Clinic Fee</span>
                <span className="font-bold tabular-nums">{formatMoney(consultation.clinicFee)}</span>
              </div>
            )}
            {consultation.discountAmount > 0 && (
              <div className="flex justify-between text-amber-700">
                <span>Discount ({consultation.discountPercent}%)</span>
                <span className="font-bold tabular-nums">-{formatMoney(consultation.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
              <span>{consultation.paymentStatus === "paid" ? "Total Paid" : "Amount Due"}</span>
              <span className={consultation.paymentStatus === "paid" ? "text-emerald-700" : "text-amber-700"}>
                {formatMoney(consultation.netAmount)}
              </span>
            </div>
          </div>

          {consultation.upiUri && qrUrl && (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-3">
              <img src={qrUrl} alt="Consultation UPI QR" className="h-32 w-32 rounded-xl bg-white p-1 shadow-sm" />
              <p className="text-xs font-bold text-indigo-700">Dynamic UPI QR Recorded</p>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-700"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}

function CollectPaymentModal({ consultation, config, onClose, onSaved }) {
  const [method, setMethod] = useState("upi_qr");
  const [discountPercent, setDiscountPercent] = useState(String(consultation?.discountPercent || 0));
  const [paymentReference, setPaymentReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const maxCap = config?.maxDiscountPercent || 0;
  const gross = round2(
    Number(consultation?.consultationFee || 0) +
      (consultation?.clinicFeeEnabled ? Number(consultation?.clinicFee || 0) : 0),
  );
  const rawDisc = Math.max(0, Number(discountPercent || 0));
  const discPct = config?.allowDiscount ? Math.min(maxCap, rawDisc) : 0;
  const discAmt = round2((gross * discPct) / 100);
  const netAmt = round2(Math.max(0, gross - discAmt));

  const upiUri =
    method === "upi_qr" && config?.upiConfigured && netAmt > 0
      ? buildClientUpiUri({
          upiId: config.upiId,
          merchantName: config.upiMerchantName,
          amount: netAmt,
          note: `Consult ${consultation?.consultationNumber || ""}`,
        })
      : "";
  const qrUrl = useQrDataUrl(upiUri);

  if (!consultation) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    if (config?.allowDiscount && rawDisc > maxCap) {
      setErr(`Discount cannot exceed admin-approved limit of ${maxCap}%.`);
      return;
    }
    setSaving(true);
    try {
      const res = await consultationsApi.collectPayment(consultation.id, {
        paymentMethod: method,
        paymentReference: paymentReference.trim() || undefined,
        discountPercent: discPct,
      });
      onSaved(res.consultation);
      onClose();
    } catch (error) {
      setErr(errorMessage(error, "Could not collect fee"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Collect Consultation Fee">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">{consultation.consultationNumber}</p>
            <h3 className="text-lg font-extrabold text-slate-900">Collect Fee · {consultation.patientName}</h3>
            <p className="text-xs text-slate-500">{consultation.doctorName}</p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {err && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{err}</div>}

          <div className="grid grid-cols-3 gap-2">
            {COLLECT_METHODS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMethod(m.key)}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  method === m.key
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {config?.allowDiscount && (
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500">
                Discount % (Admin max {maxCap}%)
              </label>
              <input
                type="number"
                min="0"
                max={maxCap}
                step="0.5"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div className="rounded-2xl bg-slate-50 p-3.5 text-sm flex items-center justify-between">
            <span className="text-slate-600">
              Gross {formatMoney(gross)}
              {discAmt > 0 ? ` − ${formatMoney(discAmt)}` : ""}
            </span>
            <span className="text-base font-extrabold text-emerald-700">{formatMoney(netAmt)}</span>
          </div>

          {method === "upi_qr" && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-center">
              {config?.upiConfigured ? (
                <div className="flex flex-col items-center gap-2">
                  {qrUrl && <img src={qrUrl} alt="Dynamic UPI QR" className="h-40 w-40 rounded-xl bg-white p-1.5 shadow-sm" />}
                  <p className="text-xs font-bold text-indigo-800">
                    Scan to pay {formatMoney(netAmt)} ({config.upiId})
                  </p>
                </div>
              ) : (
                <p className="text-xs font-semibold text-amber-700">
                  Admin has not configured Clinic UPI ID in Settings yet.
                </p>
              )}
            </div>
          )}

          <input
            value={paymentReference}
            onChange={(e) => setPaymentReference(e.target.value)}
            placeholder="UPI UTR or card receipt ref (optional)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? "Recording..." : `Confirm & Collect ${formatMoney(netAmt)}`}
          </button>
        </form>
      </div>
    </Modal>
  );
}

export default function Consultations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAptId = searchParams.get("appointmentId") || "";

  const [config, setConfig] = useState(null);
  const [listData, setListData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [filterDate, setFilterDate] = useState(() => dateKey(new Date()));
  const [showAllDates, setShowAllDates] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [payFilter, setPayFilter] = useState("all");

  // Add Consultation form state (Screenshot 1)
  const [appointmentId, setAppointmentId] = useState(initialAptId);
  const [appliedAptId, setAppliedAptId] = useState("");
  const [patientId, setPatientId] = useState(() => searchParams.get("patientId") || "");
  const [patientName, setPatientName] = useState(() => searchParams.get("patientName") || "");
  const [patientPhone, setPatientPhone] = useState(() => searchParams.get("patientPhone") || "");
  const [doctorId, setDoctorId] = useState("");
  const [customDoctor, setCustomDoctor] = useState("");
  const [department, setDepartment] = useState("Dental");
  const [consultationDate, setConsultationDate] = useState(() => dateKey(new Date()));
  const [startTime, setStartTime] = useState(() => clinicNowHHmm());
  const [endTime, setEndTime] = useState("");
  const [consultationFee, setConsultationFee] = useState("500");
  const [doctorFeePreset, setDoctorFeePreset] = useState("");
  const [doctorFee, setDoctorFee] = useState("0");
  const [clinicFeeEnabled, setClinicFeeEnabled] = useState(false);
  const [clinicFee, setClinicFee] = useState("0");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("upi_qr");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("pending");
  const [submitErr, setSubmitErr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [idemKey, setIdemKey] = useState(() =>
    crypto.randomUUID ? `con-${crypto.randomUUID()}` : `con-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  const [receiptCon, setReceiptCon] = useState(null);
  const [collectCon, setCollectCon] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      consultationsApi.config(),
      consultationsApi.list({
        q: query || undefined,
        date: showAllDates ? undefined : filterDate || undefined,
        status: statusFilter,
        paymentStatus: payFilter,
        limit: 60,
      }),
    ])
      .then(([cfg, list]) => {
        if (cancelled) return;
        setConfig(cfg);
        setListData(list);
        setError("");
        if (initialAptId && appliedAptId !== initialAptId) {
          const found = (cfg.openAppointments || []).find((a) => a.id === initialAptId);
          if (found) {
            setAppliedAptId(initialAptId);
            setAppointmentId(found.id);
            setPatientName(found.patientName || "");
            setPatientPhone(found.patientPhone || "");
            setDoctorId(found.doctorId || "");
            setCustomDoctor(found.doctorId ? "" : found.doctorName || "");
            setDepartment(found.department || "Dental");
            setConsultationDate(found.appointmentDate || dateKey(new Date()));
            setStartTime(found.appointmentTime || clinicNowHHmm());
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load consultations"));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [query, filterDate, showAllDates, statusFilter, payFilter, reloadKey, initialAptId, appliedAptId]);

  const doctors = config?.doctors || [];
  const services = config?.services || [];
  const openAppointments = config?.openAppointments || [];
  const maxCap = config?.maxDiscountPercent || 0;
  const allowDiscount = Boolean(config?.allowDiscount);

  const baseFee = Math.max(0, Number(consultationFee || 0));
  const clFee = clinicFeeEnabled ? Math.max(0, Number(clinicFee || 0)) : 0;
  const gross = round2(baseFee + clFee);
  const rawDisc = Math.max(0, Number(discountPercent || 0));
  const effDisc = allowDiscount ? Math.min(maxCap, rawDisc) : 0;
  const discAmt = round2((gross * effDisc) / 100);
  const netAmt = round2(Math.max(0, gross - discAmt));

  const liveUpiUri =
    paymentMethod === "upi_qr" && config?.upiConfigured && netAmt > 0
      ? buildClientUpiUri({
          upiId: config.upiId,
          merchantName: config.upiMerchantName,
          amount: netAmt,
          note: `Consult - ${patientName || "Patient"}`,
        })
      : "";
  const qrUrl = useQrDataUrl(liveUpiUri);

  const handleSelectAppointment = (id) => {
    setAppointmentId(id);
    const found = openAppointments.find((a) => a.id === id);
    if (found) {
      setPatientName(found.patientName || "");
      setPatientPhone(found.patientPhone || "");
      setDoctorId(found.doctorId || "");
      setCustomDoctor(found.doctorId ? "" : found.doctorName || "");
      setDepartment(found.department || "Dental");
      setConsultationDate(found.appointmentDate || dateKey(new Date()));
      setStartTime(found.appointmentTime || clinicNowHHmm());
    }
  };

  const handleSelectPreset = (id) => {
    setDoctorFeePreset(id);
    const found = services.find((s) => s.id === id);
    if (found) {
      setDoctorFee(String(found.defaultFee ?? 0));
      if (!consultationFee || consultationFee === "0") {
        setConsultationFee(String(found.defaultFee ?? 0));
      }
    }
  };

  const resetForm = () => {
    setAppointmentId("");
    setPatientId("");
    setPatientName("");
    setPatientPhone("");
    setDoctorId("");
    setCustomDoctor("");
    setStartTime(clinicNowHHmm());
    setEndTime("");
    setDoctorFeePreset("");
    setDoctorFee("0");
    setClinicFeeEnabled(false);
    setClinicFee("0");
    setDiscountPercent("0");
    setPaymentReference("");
    setNotes("");
    setStatus("pending");
    setSubmitErr("");
    if (initialAptId) setSearchParams({}, { replace: true });
    setIdemKey(
      crypto.randomUUID ? `con-${crypto.randomUUID()}` : `con-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitErr("");
    if (patientName.trim().length < 2) return setSubmitErr("Please enter the patient's name.");
    const chosenDoc = doctors.find((d) => d.id === doctorId);
    const docName = customDoctor.trim() || chosenDoc?.name || "";
    if (!docName) return setSubmitErr("Please select a doctor.");
    if (allowDiscount && rawDisc > maxCap) {
      return setSubmitErr(`Discount cannot exceed admin-approved limit of ${maxCap}%.`);
    }
    if (paymentMethod === "upi_qr" && netAmt > 0 && !config?.upiConfigured) {
      return setSubmitErr("Clinic UPI ID is not configured in Admin Settings.");
    }

    setSubmitting(true);
    try {
      const res = await consultationsApi.create({
        appointmentId: appointmentId || undefined,
        patientId: patientId || undefined,
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim() || undefined,
        doctorId: chosenDoc?.id || undefined,
        doctorName: docName,
        department,
        consultationDate,
        startTime,
        endTime: endTime || undefined,
        consultationFee: baseFee,
        doctorFee: Math.max(0, Number(doctorFee || 0)),
        clinicFeeEnabled,
        clinicFee: clFee,
        discountPercent: effDisc,
        paymentMethod,
        paymentReference: paymentMethod !== "none" ? paymentReference.trim() || undefined : undefined,
        status,
        notes: notes.trim() || undefined,
        idempotencyKey: idemKey,
      });
      setReceiptCon(res.consultation);
      resetForm();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setSubmitErr(errorMessage(err, "Failed to save consultation"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (con, nextStatus) => {
    try {
      await consultationsApi.updateStatus(con.id, { status: nextStatus });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "Could not update consultation status"));
    }
  };

  if (loading && !listData) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }
  if (error && !listData) {
    return <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  }

  const items = listData?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
            <Icon name="clipboard" className="h-3.5 w-3.5" />
            OPD Consultation &amp; Billing
          </span>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900">Consultations</h1>
          <p className="text-sm text-slate-500">
            Record doctor consultations, consultation + clinic fees, doctor share &amp; collect payment via Dynamic UPI QR.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setRefreshing(true); setReloadKey((k) => k + 1); }}
          disabled={refreshing}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
        >
          <Icon name="refresh" className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Add Consultation Form (Screenshot 1) */}
        <form onSubmit={handleSubmit} className="xl:col-span-5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4 self-start">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Add Consultation</h2>
              <p className="text-xs text-slate-500">Link appointment or record walk-in OPD</p>
            </div>
            {allowDiscount && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                Max discount: {maxCap}%
              </span>
            )}
          </div>

          {submitErr && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{submitErr}</div>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Appointment (optional)</label>
              <select
                value={appointmentId}
                onChange={(e) => handleSelectAppointment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Walk-in / Select Appointment</option>
                {openAppointments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.appointmentNumber} · {a.patientName} ({a.appointmentTime})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Doctor *</label>
              <select
                value={doctorId}
                onChange={(e) => {
                  setDoctorId(e.target.value);
                  if (e.target.value) setCustomDoctor("");
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select Doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.designation})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!doctorId && (
            <input
              value={customDoctor}
              onChange={(e) => setCustomDoctor(e.target.value)}
              placeholder="Or enter visiting doctor name"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          )}

          <PatientAutocomplete
            name={patientName}
            phone={patientPhone}
            onChangeName={(val) => {
              setPatientName(val);
              setPatientId("");
            }}
            onChangePhone={setPatientPhone}
            onSelectPatient={(p) => setPatientId(p.patientId || "")}
            placeholder="Select or enter patient name"
          />

          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Date</label>
              <input
                type="date"
                value={consultationDate}
                onChange={(e) => setConsultationDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Start Time *</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Dept</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
              >
                <option value="Dental">Dental</option>
                <option value="Skin">Skin</option>
                <option value="General">General</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Consultation Fee (₹)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={consultationFee}
                onChange={(e) => setConsultationFee(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Doctor Fee (₹)</label>
              {services.length > 0 && (
                <select
                  value={doctorFeePreset}
                  onChange={(e) => handleSelectPreset(e.target.value)}
                  className="mb-1.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Select Doctor Fee</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatMoney(s.defaultFee)})
                    </option>
                  ))}
                </select>
              )}
              <input
                type="number"
                min="0"
                step="1"
                value={doctorFee}
                onChange={(e) => setDoctorFee(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Clinic Fee (₹)</label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700">
                <input type="checkbox" checked={clinicFeeEnabled} onChange={(e) => setClinicFeeEnabled(e.target.checked)} />
                <span>Clinic Fee — {formatMoney(clinicFeeEnabled ? Number(clinicFee || 0) : 0)}</span>
              </label>
              {clinicFeeEnabled && (
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={clinicFee}
                  onChange={(e) => setClinicFee(e.target.value)}
                  placeholder="Clinic fee ₹"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
                />
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            {allowDiscount && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Discount %</label>
                <input
                  type="number"
                  min="0"
                  max={maxCap}
                  step="0.5"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600">Payment Method</label>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPaymentMethod(opt.key)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    paymentMethod === opt.key
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === "upi_qr" && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-center">
              {config?.upiConfigured ? (
                netAmt > 0 ? (
                  <div className="flex flex-col items-center gap-2">
                    {qrUrl && <img src={qrUrl} alt="Dynamic UPI QR" className="h-36 w-36 rounded-xl bg-white p-1.5 shadow-sm" />}
                    <p className="text-xs font-bold text-indigo-800">Scan to pay exact {formatMoney(netAmt)}</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Enter fee greater than ₹0 to show Dynamic QR.</p>
                )
              ) : (
                <p className="text-xs font-semibold text-amber-700">Clinic UPI ID is not configured yet.</p>
              )}
            </div>
          )}

          {paymentMethod !== "none" && (
            <input
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="Payment Ref / UTR (optional)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Chief complaint, diagnosis or follow-up notes..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm">
            <span className="font-semibold text-slate-600">
              Patient Total{clinicFeeEnabled ? " (+Clinic)" : ""}
              {discAmt > 0 ? ` − ${formatMoney(discAmt)}` : ""}
            </span>
            <span className="text-lg font-extrabold text-emerald-700">{formatMoney(netAmt)}</span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting
              ? "Saving..."
              : paymentMethod === "none"
                ? "Save Consultation (Pay Later)"
                : `Save Consultation & Record ${formatMoney(netAmt)}`}
          </button>
        </form>

        {/* Right: Consultation Queue */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[180px]">
                <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search consult #, apt #, patient, doctor..."
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {!showAllDates && (
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              )}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                <input type="checkbox" checked={showAllDates} onChange={(e) => setShowAllDates(e.target.checked)} />
                All Dates
              </label>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <select
                value={payFilter}
                onChange={(e) => setPayFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="all">All Payment Status</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>
          </div>

          {!items.length ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
              <Icon name="clipboard" className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-bold text-slate-700">No consultations recorded in this view</p>
              <p className="mt-1 text-xs text-slate-400">Record a walk-in or linked consultation on the left.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((c) => {
                const st = STATUS_STYLE[c.status] || { label: c.status, cls: "bg-slate-100 text-slate-600" };
                return (
                  <div key={c.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-indigo-700">{c.consultationNumber}</span>
                          {c.appointmentNumber && (
                            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-sky-700">
                              {c.appointmentNumber}
                            </span>
                          )}
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>{st.label}</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              c.paymentStatus === "paid"
                                ? "bg-emerald-50 text-emerald-700"
                                : c.paymentStatus === "refunded"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {c.paymentStatus === "paid"
                              ? `Paid (${c.paymentMethod === "upi_qr" ? "UPI QR" : c.paymentMethod})`
                              : c.paymentStatus === "refunded"
                                ? "Refunded"
                                : "Fee Pending"}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-extrabold text-slate-900">
                          {c.patientName}
                          {c.patientPhone ? <span className="ml-2 text-xs font-medium text-slate-400">{c.patientPhone}</span> : null}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {c.doctorName} ({c.department}) · {c.consultationDate} · {c.startTime}
                          {c.endTime ? `–${c.endTime}` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-lg font-extrabold tabular-nums text-slate-900">{formatMoney(c.netAmount)}</p>
                        {c.doctorFee > 0 && <p className="text-[11px] text-slate-400">Doc Share: {formatMoney(c.doctorFee)}</p>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {c.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(c, "in_progress")}
                            className="cursor-pointer rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                          >
                            Start
                          </button>
                        )}
                        {(c.status === "pending" || c.status === "in_progress") && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(c, "completed")}
                            className="cursor-pointer rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                          >
                            Complete
                          </button>
                        )}
                        {c.status !== "completed" && c.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(c, "cancelled")}
                            className="cursor-pointer rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {c.paymentStatus === "pending" && c.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => setCollectCon(c)}
                            className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                          >
                            Collect Fee
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptCon(c)}
                          className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                          Receipt
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {receiptCon && <ConsultationReceiptModal consultation={receiptCon} onClose={() => setReceiptCon(null)} />}
      {collectCon && (
        <CollectPaymentModal
          consultation={collectCon}
          config={config}
          onClose={() => setCollectCon(null)}
          onSaved={(updated) => {
            setReceiptCon(updated);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
