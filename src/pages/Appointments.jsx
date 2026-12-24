import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { appointmentsApi } from "../api/services";
import { errorMessage } from "../api/axios";
import Icon from "../components/Icon";
import PatientAutocomplete from "../components/PatientAutocomplete";
import WhatsAppAppointmentModal from "../components/WhatsAppAppointmentModal";
import { normalizeWhatsAppPhone } from "../utils/whatsapp";
import { ErrorState, Spinner } from "../components/Loader";
import { dateKey, pad } from "../utils/attendance";

const APPOINTMENT_TYPES = [
  "Consultation",
  "First Visit",
  "Follow-up",
  "Dental Procedure",
  "Skin Procedure",
  "Emergency",
];

const DURATIONS = [10, 15, 20, 30, 45, 60, 90, 120];

const STATUS_STYLE = {
  pending_confirmation: { label: "Pending Website Confirm", cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200" },
  scheduled: { label: "Scheduled", cls: "bg-indigo-50 text-indigo-700" },
  checked_in: { label: "Checked In", cls: "bg-amber-50 text-amber-700" },
  completed: { label: "Completed", cls: "bg-emerald-50 text-emerald-700" },
  cancelled: { label: "Cancelled", cls: "bg-rose-50 text-rose-700" },
  no_show: { label: "No Show", cls: "bg-slate-100 text-slate-600" },
};

function ConfirmWebsiteModal({ appointment, doctors = [], onClose, onConfirmed }) {
  const [appointmentDate, setAppointmentDate] = useState(appointment.appointmentDate || dateKey(new Date()));
  const [appointmentTime, setAppointmentTime] = useState(appointment.appointmentTime || "10:30");
  const [durationMinutes, setDurationMinutes] = useState(String(appointment.durationMinutes || 30));
  const [doctorId, setDoctorId] = useState(appointment.doctorId || "");
  const [customDoctor, setCustomDoctor] = useState(!appointment.doctorId && appointment.doctorName ? appointment.doctorName : "");
  const [notes, setNotes] = useState(appointment.notes || "");
  const [forceDoubleBook, setForceDoubleBook] = useState(false);

  const queryKey = `${appointmentDate}|${appointmentTime}|${durationMinutes}|${doctorId}`;
  const [conflictResult, setConflictResult] = useState({ key: "", conflicts: [] });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const checking = conflictResult.key !== queryKey;
  const conflicts = conflictResult.conflicts;

  useEffect(() => {
    let cancelled = false;
    const keySnapshot = `${appointmentDate}|${appointmentTime}|${durationMinutes}|${doctorId}`;
    appointmentsApi
      .conflicts(appointment.id, {
        date: appointmentDate,
        time: appointmentTime,
        durationMinutes,
        doctorId: doctorId || undefined,
      })
      .then((res) => {
        if (!cancelled) setConflictResult({ key: keySnapshot, conflicts: res?.conflicts || [] });
      })
      .catch(() => {
        if (!cancelled) setConflictResult({ key: keySnapshot, conflicts: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [appointment.id, appointmentDate, appointmentTime, durationMinutes, doctorId]);

  const handleConfirm = async (e) => {
    e.preventDefault();
    setErr("");
    if (conflicts.length > 0 && !forceDoubleBook) {
      setErr("Another appointment already occupies this time slot. Adjust the time or tick Override.");
      return;
    }
    const chosenDoc = doctors.find((d) => d.id === doctorId);
    const doctorName = customDoctor.trim() || chosenDoc?.name || undefined;
    setSaving(true);
    try {
      const res = await appointmentsApi.confirm(appointment.id, {
        appointmentDate,
        appointmentTime,
        durationMinutes: Number(durationMinutes || 30),
        doctorId: chosenDoc?.id || "",
        doctorName,
        notes: notes.trim() || undefined,
        forceDoubleBook,
      });
      onConfirmed(res.appointment);
      onClose();
    } catch (e2) {
      setErr(errorMessage(e2, "Could not confirm slot"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
              Website Request · {appointment.appointmentNumber}
            </span>
            <h3 className="mt-1 text-lg font-extrabold text-slate-900">
              Confirm Slot for {appointment.patientName}
            </h3>
            <p className="text-xs text-slate-500">
              {appointment.serviceName || appointment.appointmentType}
              {appointment.patientPhone ? ` · ${appointment.patientPhone}` : ""}
              {appointment.branch?.name ? ` · ${appointment.branch.name}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        {err && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {err}
          </div>
        )}

        <form onSubmit={handleConfirm} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Date *</label>
              <input
                type="date"
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Time *</label>
              <input
                type="time"
                value={appointmentTime}
                onChange={(e) => setAppointmentTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Duration *</label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
              >
                {DURATIONS.map((m) => (
                  <option key={m} value={String(m)}>
                    {m} Min
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Assign Doctor (optional)</label>
            <select
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value);
                if (e.target.value) setCustomDoctor("");
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="">Any Available / Assign Later</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.designation})
                </option>
              ))}
            </select>
            {!doctorId && (
              <input
                value={customDoctor}
                onChange={(e) => setCustomDoctor(e.target.value)}
                placeholder="Or enter doctor name"
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            )}
          </div>

          {checking ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Checking clinic calendar for conflicts...
            </div>
          ) : conflicts.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              Slot is free on {appointmentDate} at {appointmentTime} — no overlapping bookings.
            </div>
          ) : (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-2">
              <p className="font-bold">
                Slot Conflict ({conflicts.length} existing booking{conflicts.length === 1 ? "" : "s"} overlap):
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-rose-700">
                {conflicts.map((c) => (
                  <li key={c.id}>
                    <b>{c.appointmentTime}</b> ({c.durationMinutes} min) · {c.patientName} ({c.appointmentNumber})
                    {c.doctorName ? ` · ${c.doctorName}` : ""}
                  </li>
                ))}
              </ul>
              <label className="flex items-center gap-2 font-semibold text-rose-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceDoubleBook}
                  onChange={(e) => setForceDoubleBook(e.target.checked)}
                />
                <span>Override conflict &amp; confirm anyway</span>
              </label>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || checking || (conflicts.length > 0 && !forceDoubleBook)}
              className="cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? "Confirming..." : "Confirm & Schedule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function clinicNowHHmm() {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export default function Appointments() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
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
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [whatsAppTarget, setWhatsAppTarget] = useState(null);
  const [lastWhatsAppApt, setLastWhatsAppApt] = useState(null);

  // Scheduling Form (Screenshot 2)
  const [appointmentFor, setAppointmentFor] = useState("Dentist");
  const [patientId, setPatientId] = useState(() => searchParams.get("patientId") || "");
  const [patientName, setPatientName] = useState(() => searchParams.get("patientName") || "");
  const [patientPhone, setPatientPhone] = useState(() => searchParams.get("patientPhone") || "");
  const [doctorId, setDoctorId] = useState("");
  const [customDoctor, setCustomDoctor] = useState("");
  const [appointmentDate, setAppointmentDate] = useState(() => dateKey(new Date()));
  const [appointmentTime, setAppointmentTime] = useState(() => clinicNowHHmm());
  const [appointmentType, setAppointmentType] = useState("Consultation");
  const [durationMinutes, setDurationMinutes] = useState("15");
  const [preOpMinutes, setPreOpMinutes] = useState("0");
  const [postOpMinutes, setPostOpMinutes] = useState("0");
  const [notes, setNotes] = useState("");
  const [submitErr, setSubmitErr] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [idemKey, setIdemKey] = useState(() =>
    crypto.randomUUID ? `apt-${crypto.randomUUID()}` : `apt-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    const id = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      appointmentsApi.config(),
      appointmentsApi.list({
        q: query || undefined,
        date: showAllDates || statusFilter === "pending_confirmation" ? undefined : filterDate || undefined,
        status: statusFilter,
        limit: 60,
      }),
    ])
      .then(([cfg, list]) => {
        if (cancelled) return;
        setConfig(cfg);
        setListData(list);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load appointments"));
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
  }, [query, filterDate, showAllDates, statusFilter, reloadKey]);

  const doctors = config?.doctors || [];

  const resetForm = () => {
    setPatientId("");
    setPatientName("");
    setPatientPhone("");
    setDoctorId("");
    setCustomDoctor("");
    setAppointmentTime(clinicNowHHmm());
    setPreOpMinutes("0");
    setPostOpMinutes("0");
    setNotes("");
    setSubmitErr("");
    setIdemKey(
      crypto.randomUUID ? `apt-${crypto.randomUUID()}` : `apt-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
  };

  const handleBookSubmit = async (e) => {
    e.preventDefault();
    setSubmitErr("");
    setSuccessMsg("");
    if (patientName.trim().length < 2) {
      setSubmitErr("Please enter the patient's name.");
      return;
    }
    const chosenDoc = doctors.find((d) => d.id === doctorId);
    const doctorName = customDoctor.trim() || chosenDoc?.name || "";
    if (!doctorName) {
      setSubmitErr("Please select a doctor / provider.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await appointmentsApi.create({
        visitType: "appointment",
        appointmentFor,
        patientId: patientId || undefined,
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim() || undefined,
        doctorId: chosenDoc?.id || undefined,
        doctorName,
        appointmentDate,
        appointmentTime,
        appointmentType,
        durationMinutes: Number(durationMinutes || 15),
        preOpMinutes: Number(preOpMinutes || 0),
        postOpMinutes: Number(postOpMinutes || 0),
        notes: notes.trim() || undefined,
        idempotencyKey: idemKey,
      });
      setSuccessMsg(`Scheduled ${res.appointment.appointmentNumber} for ${res.appointment.patientName}`);
      setLastWhatsAppApt(res.appointment);
      resetForm();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setSubmitErr(errorMessage(err, "Failed to schedule appointment"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (apt, nextStatus) => {
    try {
      await appointmentsApi.updateStatus(apt.id, { status: nextStatus });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "Could not update appointment status"));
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
  const pendingWebCount = listData?.pendingWebCount || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
            <Icon name="calendar" className="h-3.5 w-3.5" />
            Scheduling
          </span>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900">Appointments</h1>
          <p className="text-sm text-slate-500">
            Schedule patient slots by provider, duration, pre-op/post-op timing &amp; start Consultations when the patient arrives.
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
        {/* Left: Add Appointment (Screenshot 2) */}
        <form onSubmit={handleBookSubmit} className="xl:col-span-5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4 self-start">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-slate-900">Add Appointment</h2>
            <p className="text-xs text-slate-500">Reserve time slot (fees are collected in Consultations)</p>
          </div>

          {submitErr && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{submitErr}</div>}
          {successMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
              <span>{successMsg}</span>
              {lastWhatsAppApt && normalizeWhatsAppPhone(lastWhatsAppApt.patientPhone) && (
                <button
                  type="button"
                  onClick={() => setWhatsAppTarget(lastWhatsAppApt)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                >
                  <Icon name="whatsapp" className="h-3.5 w-3.5" />
                  Send WhatsApp
                </button>
              )}
            </div>
          )}

          {/* PATIENT & PROVIDER */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-3">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Patient &amp; Provider</p>

            <PatientAutocomplete
              name={patientName}
              phone={patientPhone}
              onChangeName={(val) => {
                setPatientName(val);
                setPatientId("");
              }}
              onChangePhone={setPatientPhone}
              onSelectPatient={(p) => setPatientId(p.patientId || "")}
              placeholder="Search past or enter name"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Appointment For *</label>
                <select
                  value={appointmentFor}
                  onChange={(e) => setAppointmentFor(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="Dentist">Dentist</option>
                  <option value="Dermatologist">Dermatologist</option>
                  <option value="Skin">Skin Specialist</option>
                  <option value="General">General</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Doctor / Dentist *</label>
                <select
                  value={doctorId}
                  onChange={(e) => {
                    setDoctorId(e.target.value);
                    if (e.target.value) setCustomDoctor("");
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select Doctor...</option>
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
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            )}
          </div>

          {/* SCHEDULE & TIMING */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-3">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Schedule &amp; Timing</p>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Scheduled Date *</label>
                <input
                  type="date"
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Scheduled Time *</label>
                <input
                  type="time"
                  value={appointmentTime}
                  onChange={(e) => setAppointmentTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Appointment Type</label>
                <select
                  value={appointmentType}
                  onChange={(e) => setAppointmentType(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                >
                  {APPOINTMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Duration *</label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                >
                  {DURATIONS.map((m) => (
                    <option key={m} value={String(m)}>
                      {m} Min
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Pre-op (min)</label>
                <input
                  type="number"
                  min="0"
                  max="240"
                  value={preOpMinutes}
                  onChange={(e) => setPreOpMinutes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Post-op (min)</label>
                <input
                  type="number"
                  min="0"
                  max="240"
                  value={postOpMinutes}
                  onChange={(e) => setPostOpMinutes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Notes (optional)</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Slot instructions or follow-up note"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? "Saving..." : "Save Appointment"}
          </button>
        </form>

        {/* Right: Scheduled Queue */}
        <div className="xl:col-span-7 space-y-4">
          {pendingWebCount > 0 && statusFilter !== "pending_confirmation" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs">
              <div className="text-amber-900">
                <p className="font-extrabold">
                  {pendingWebCount} Website Booking Request{pendingWebCount === 1 ? "" : "s"} Pending Slot Confirmation
                </p>
                <p className="text-amber-700">Check slot availability and confirm before patient arrival.</p>
              </div>
              <button
                type="button"
                onClick={() => setStatusFilter("pending_confirmation")}
                className="cursor-pointer rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
              >
                Review Website Requests ({pendingWebCount})
              </button>
            </div>
          )}

          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[180px]">
                <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search patient, phone, apt #..."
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
                <option value="pending_confirmation">Pending Website Confirm</option>
                <option value="scheduled">Scheduled</option>
                <option value="checked_in">Checked In</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="no_show">No Show</option>
              </select>
            </div>
          </div>

          {!items.length ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
              <Icon name="calendar" className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-bold text-slate-700">No appointments in this view</p>
              <p className="mt-1 text-xs text-slate-400">Add a new appointment on the left or switch to All Dates.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((a) => {
                const st = STATUS_STYLE[a.status] || { label: a.status, cls: "bg-slate-100 text-slate-600" };
                return (
                  <div key={a.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-indigo-700">{a.appointmentNumber}</span>
                          {a.bookingSource === "website" && (
                            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-200">
                              Website
                            </span>
                          )}
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>{st.label}</span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                            {a.appointmentFor || a.department}
                          </span>
                          {a.branch?.name && (
                            <span className="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500 border border-slate-200">
                              {a.branch.name}
                            </span>
                          )}
                          {a.linkedConsultation && (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                              Consultation Started
                            </span>
                          )}
                          {a.whatsappSentCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200"
                              title={`WhatsApp sent ${a.whatsappSentCount}×${a.whatsappLastSentByName ? ` by ${a.whatsappLastSentByName}` : ""}`}
                            >
                              <Icon name="whatsapp" className="h-3 w-3" />
                              WA Sent{a.whatsappSentCount > 1 ? ` (${a.whatsappSentCount})` : ""}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-base font-extrabold text-slate-900">
                          {a.patientName}
                          {a.patientPhone ? <span className="ml-2 text-xs font-medium text-slate-400">{a.patientPhone}</span> : null}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {a.appointmentType || a.serviceName} · {a.doctorName || "Doctor TBD"} · {a.appointmentDate} at {a.appointmentTime}
                        </p>
                      </div>

                      <div className="text-right text-xs text-slate-500">
                        <p className="font-bold text-slate-800">{a.durationMinutes ?? 15} min</p>
                        {(a.preOpMinutes > 0 || a.postOpMinutes > 0) && (
                          <p>Pre {a.preOpMinutes || 0}m · Post {a.postOpMinutes || 0}m</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {a.status === "pending_confirmation" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmTarget(a)}
                              className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              Check &amp; Confirm Slot
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(a, "cancelled")}
                              className="cursor-pointer rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {a.status === "scheduled" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(a, "checked_in")}
                            className="cursor-pointer rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100"
                          >
                            Check In
                          </button>
                        )}
                        {(a.status === "scheduled" || a.status === "checked_in") && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(a, "completed")}
                            className="cursor-pointer rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                          >
                            Complete
                          </button>
                        )}
                        {a.status === "scheduled" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(a, "cancelled")}
                            className="cursor-pointer rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {a.status !== "pending_confirmation" && a.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => setWhatsAppTarget(a)}
                            title={
                              normalizeWhatsAppPhone(a.patientPhone)
                                ? "Send confirmation / reminder via WhatsApp Web"
                                : "Patient phone missing or invalid"
                            }
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                              normalizeWhatsAppPhone(a.patientPhone)
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-slate-200 bg-slate-50 text-slate-400"
                            }`}
                          >
                            <Icon name="whatsapp" className="h-4 w-4" />
                            <span>WhatsApp</span>
                          </button>
                        )}
                        {!a.linkedConsultation && a.status !== "cancelled" && a.status !== "pending_confirmation" && (
                          <button
                            type="button"
                            onClick={() => navigate(`/consultations?appointmentId=${a.id}`)}
                            className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                          >
                            Start Consultation →
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {confirmTarget && (
        <ConfirmWebsiteModal
          appointment={confirmTarget}
          doctors={doctors}
          onClose={() => setConfirmTarget(null)}
          onConfirmed={(confirmed) => {
            setSuccessMsg(`Confirmed website slot ${confirmed.appointmentNumber} for ${confirmed.patientName}`);
            setLastWhatsAppApt(confirmed);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {whatsAppTarget && (
        <WhatsAppAppointmentModal
          appointment={whatsAppTarget}
          clinicName={config?.branch?.name || "DNA Skin & Dental Clinic"}
          onClose={() => setWhatsAppTarget(null)}
          onSent={() => setReloadKey((k) => k + 1)}
        />
      )}
    </div>
  );
}
