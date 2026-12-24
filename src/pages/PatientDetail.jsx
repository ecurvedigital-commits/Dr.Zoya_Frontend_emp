import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import { patientsApi } from "../api/services";
import { assetUrl, errorMessage } from "../api/axios";
import { useApp } from "../context/appContext";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";
import { EmpPatientFormModal } from "./Patients";
import { dateKey, formatMoney } from "../utils/attendance";
import { exportPatientInvoicePdf, formatInvoiceMethodLabel, printPatientInvoiceReceipt } from "../utils/patientInvoicePdf";
import WhatsAppReceiptModal from "../components/WhatsAppReceiptModal";
import { buildInvoiceWhatsAppMessage } from "../utils/whatsapp";

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function computeSplitState(paymentMethod, amount, splitValues) {
  const target = round2(Math.max(0, Number(amount || 0)));
  const cash = round2(Math.max(0, Number(splitValues?.cash || 0)));
  const upi_qr = round2(Math.max(0, Number(splitValues?.upi_qr || 0)));
  const card = round2(Math.max(0, Number(splitValues?.card || 0)));
  const sum = round2(cash + upi_qr + card);
  const diff = round2(target - sum);
  const upiShare = paymentMethod === "upi_qr" ? target : paymentMethod === "split" ? upi_qr : 0;
  return { cash, upi_qr, card, sum, diff, upiShare, valid: paymentMethod !== "split" || (target > 0 && Math.abs(diff) <= 0.01) };
}

function PaymentMethodAndSplit({
  paymentMethod,
  onMethodChange,
  amount,
  splitValues,
  onSplitChange,
  config,
  qrNote,
}) {
  const st = computeSplitState(paymentMethod, amount, splitValues);
  const liveUpiUri =
    config?.upiId && st.upiShare > 0
      ? buildClientUpiUri({
          upiId: config.upiId,
          merchantName: config.upiMerchantName || config.clinicName,
          amount: st.upiShare,
          note: qrNote,
        })
      : "";
  const qrUrl = useQrDataUrl(liveUpiUri);

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { k: "upi_qr", label: "UPI / QR" },
          { k: "cash", label: "Cash" },
          { k: "card", label: "Card" },
          { k: "split", label: "Split Pay" },
        ].map((m) => (
          <button
            key={m.k}
            type="button"
            onClick={() => {
              onMethodChange(m.k);
              if (m.k === "split" && st.sum === 0 && Number(amount || 0) > 0) {
                onSplitChange({ cash: String(amount), upi_qr: "0", card: "0" });
              }
            }}
            className={`cursor-pointer rounded-xl border py-2 text-xs font-bold transition ${
              paymentMethod === m.k
                ? "border-indigo-600 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {paymentMethod === "split" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between font-bold">
            <span className="text-amber-900">SPLIT PAYMENT (TOTAL {formatMoney(amount)})</span>
            <span className={Math.abs(st.diff) <= 0.01 ? "text-emerald-700" : "text-rose-700"}>
              {Math.abs(st.diff) <= 0.01
                ? `Matched ${formatMoney(amount)}`
                : st.diff > 0
                  ? `Remaining ${formatMoney(st.diff)}`
                  : `Over by ${formatMoney(-st.diff)}`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-0.5 block text-[10px] font-bold text-slate-600">Cash (₹)</label>
              <input
                type="number"
                min="0"
                step="any"
                value={splitValues.cash}
                onChange={(e) => onSplitChange({ ...splitValues, cash: e.target.value })}
                className="w-full rounded-lg border bg-white px-2 py-1 text-xs font-bold"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-bold text-slate-600">UPI / QR (₹)</label>
              <input
                type="number"
                min="0"
                step="any"
                value={splitValues.upi_qr}
                onChange={(e) => onSplitChange({ ...splitValues, upi_qr: e.target.value })}
                className="w-full rounded-lg border bg-white px-2 py-1 text-xs font-bold"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-bold text-slate-600">Card (₹)</label>
              <input
                type="number"
                min="0"
                step="any"
                value={splitValues.card}
                onChange={(e) => onSplitChange({ ...splitValues, card: e.target.value })}
                className="w-full rounded-lg border bg-white px-2 py-1 text-xs font-bold"
              />
            </div>
          </div>
        </div>
      )}

      {(paymentMethod === "upi_qr" || (paymentMethod === "split" && st.upi_qr > 0)) && (
        <div className="flex flex-col items-center gap-1 rounded-2xl border border-indigo-200 bg-white p-3 text-center">
          {config?.upiId ? (
            st.upiShare > 0 && qrUrl ? (
              <>
                <img src={qrUrl} alt="UPI QR" className="h-32 w-32 rounded-xl" />
                <span className="text-xs font-bold text-indigo-800">
                  Scan to pay {formatMoney(st.upiShare)} {paymentMethod === "split" ? "(UPI Share)" : ""}
                </span>
              </>
            ) : (
              <span className="text-xs text-slate-500">Enter UPI amount above to render QR.</span>
            )
          ) : (
            <span className="text-xs font-semibold text-amber-700">Clinic UPI ID is not configured in Admin Settings.</span>
          )}
        </div>
      )}
    </div>
  );
}

function buildClientUpiUri({ upiId, merchantName, amount, note }) {
  if (!upiId || !(amount > 0)) return "";
  const params = new URLSearchParams({
    pa: String(upiId).trim(),
    pn: String(merchantName || "DNA Skin & Dental Clinic").trim(),
    am: Number(amount).toFixed(2),
    cu: "INR",
    tn: String(note || "Clinic Payment").slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

function useQrDataUrl(upiUri) {
  const [qrState, setQrState] = useState({ uri: "", url: "" });
  useEffect(() => {
    if (!upiUri) return;
    let cancelled = false;
    QRCode.toDataURL(upiUri, { width: 170, margin: 1 })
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

function EmpAddInvoiceModal({ patient, config, invoice = null, onClose, onSaved }) {
  const isEdit = Boolean(invoice);
  const maxDisc = Number(config?.maxDiscountPercent ?? 0);
  const services = config?.services || [];
  const doctors = config?.doctors || [];

  const [invoiceDate, setInvoiceDate] = useState(() => invoice?.invoiceDate || dateKey(new Date()));
  const [department, setDepartment] = useState(() => invoice?.department || "Dental");
  const [doctorId, setDoctorId] = useState(() => invoice?.doctorId || "");
  const [discountType, setDiscountType] = useState(() => (invoice && (invoice.discountAmount || 0) > 0 && !(invoice.discountPercent > 0) ? "amount" : "percent"));
  const [discountValue, setDiscountValue] = useState(() => String(invoice?.discountPercent || 0));
  const [notes, setNotes] = useState(() => invoice?.notes || "");
  const [items, setItems] = useState(() =>
    (invoice?.items || []).map((it, idx) => ({
      key: it.id || `ex-${idx}`,
      serviceId: it.serviceId || null,
      name: it.name,
      category: it.category || "Procedure",
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      lockedPrice: Boolean(it.serviceId && Number(it.unitPrice || 0) > 0),
    })),
  );
  const [editPayments, setEditPayments] = useState(() =>
    (invoice?.payments || []).map((pm) => ({
      id: pm.id,
      paymentNumber: pm.paymentNumber,
      amount: String(pm.amount),
      paidDate: pm.paidDate,
      paymentMethod: pm.paymentMethod || "cash",
      paymentSplit: {
        cash: String(pm.paymentSplit?.cash ?? (pm.paymentMethod === "cash" ? pm.amount : 0)),
        upi_qr: String(pm.paymentSplit?.upi_qr ?? (pm.paymentMethod === "upi_qr" ? pm.amount : 0)),
        card: String(pm.paymentSplit?.card ?? (pm.paymentMethod === "card" ? pm.amount : 0)),
      },
      note: pm.note || "",
      paymentReference: pm.paymentReference || "",
    })),
  );
  const [pickerSearch, setPickerSearch] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");

  const [collectMode, setCollectMode] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paidDate, setPaidDate] = useState(() => dateKey(new Date()));
  const [paymentMethod, setPaymentMethod] = useState("upi_qr");
  const [paymentSplit, setPaymentSplit] = useState({ cash: "0", upi_qr: "0", card: "0" });
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNote, setPaymentNote] = useState("Phase 1 Sitting");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [idemKey] = useState(() =>
    crypto.randomUUID ? `empinv-${crypto.randomUUID()}` : `empinv-${Date.now()}-${Math.random()}`,
  );

  const addItem = (entry) => {
    setItems((prev) => {
      const idx = entry.serviceId
        ? prev.findIndex((x) => x.serviceId === entry.serviceId)
        : prev.findIndex((x) => !x.serviceId && x.name.toLowerCase() === entry.name.toLowerCase());
      if (idx >= 0) return prev.map((x, i) => (i === idx ? { ...x, quantity: Number(x.quantity || 1) + 1 } : x));
      return [
        ...prev,
        {
          key: `${Date.now()}-${Math.random()}`,
          serviceId: entry.serviceId || null,
          name: entry.name,
          category: entry.category || "Procedure",
          quantity: 1,
          unitPrice: Number(entry.unitPrice || 0),
          lockedPrice: Boolean(entry.serviceId && Number(entry.unitPrice || 0) > 0),
        },
      ];
    });
  };

  const subtotal = round2(items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.unitPrice || 0), 0));
  const maxAllowedAmt = round2((subtotal * maxDisc) / 100);
  const rawDiscVal = maxDisc > 0 ? Math.max(0, Number(discountValue || 0)) : 0;
  const discAmt =
    discountType === "amount"
      ? round2(Math.min(subtotal, rawDiscVal))
      : round2((subtotal * Math.min(100, rawDiscVal)) / 100);
  const discPct =
    subtotal > 0 ? round2((discAmt / subtotal) * 100) : discountType === "percent" ? Math.min(100, rawDiscVal) : 0;
  const grandTotal = round2(Math.max(0, subtotal - discAmt));
  const payAmtNum = round2(Math.max(0, Number(paymentAmount || 0)));
  const editedPaidTotal = round2(editPayments.reduce((s, p) => s + Math.max(0, Number(p.amount || 0)), 0));

  const submitInvoice = async (withPayment) => {
    setErr("");
    if (!items.length) return setErr("Select at least one procedure.");
    if (discAmt > maxAllowedAmt + 0.01) {
      return setErr(
        maxDisc === 0 ? "Discounts are disabled by Admin." : `Discount cannot exceed ${maxDisc}% (max ${formatMoney(maxAllowedAmt)}).`,
      );
    }

    const chosenDoc = doctors.find((d) => d.id === doctorId);
    const commonPayload = {
      invoiceDate,
      department,
      doctorId: chosenDoc?.id || "",
      doctorName: chosenDoc?.name || undefined,
      items: items.map((it) => ({
        serviceId: it.serviceId || undefined,
        category: it.category,
        name: it.name,
        quantity: Number(it.quantity || 1),
        unitPrice: Number(it.unitPrice || 0),
      })),
      discountType,
      discountValue: rawDiscVal,
      discountPercent: discPct,
      discountAmount: discAmt,
      notes: notes.trim() || undefined,
    };

    if (isEdit) {
      if (editedPaidTotal > grandTotal + 0.01) {
        return setErr(`Recorded payments (${formatMoney(editedPaidTotal)}) cannot exceed updated Grand Total (${formatMoney(grandTotal)}).`);
      }
      for (const pm of editPayments) {
        const pAmt = round2(Number(pm.amount || 0));
        if (pAmt <= 0) return setErr(`Payment ${pm.paymentNumber} amount must be > ₹0.`);
        const st = computeSplitState(pm.paymentMethod, pAmt, pm.paymentSplit);
        if (!st.valid) return setErr(`Split payment amounts for ${pm.paymentNumber} must equal ${formatMoney(pAmt)}.`);
        if (st.upiShare > 0 && !config?.upiId) return setErr("Clinic UPI ID is not configured in Admin Settings.");
      }
      setSaving(true);
      try {
        await patientsApi.updateInvoice(invoice.id, {
          ...commonPayload,
          payments: editPayments.map((pm) => {
            const pAmt = round2(Number(pm.amount || 0));
            const st = computeSplitState(pm.paymentMethod, pAmt, pm.paymentSplit);
            return {
              id: pm.id,
              amount: pAmt,
              paidDate: pm.paidDate,
              paymentMethod: pm.paymentMethod,
              ...(pm.paymentMethod === "split" ? { paymentSplit: { cash: st.cash, upi_qr: st.upi_qr, card: st.card } } : {}),
              paymentReference: pm.paymentReference.trim() || undefined,
              note: pm.note.trim() || undefined,
            };
          }),
        });
        onSaved();
        onClose();
      } catch (e) {
        setErr(errorMessage(e));
      } finally {
        setSaving(false);
      }
      return;
    }

    let splitPayload;
    if (withPayment) {
      if (payAmtNum <= 0) return setErr("Enter payment amount > ₹0.");
      if (payAmtNum > grandTotal + 0.01) return setErr(`Amount cannot exceed ${formatMoney(grandTotal)}.`);
      const st = computeSplitState(paymentMethod, payAmtNum, paymentSplit);
      if (!st.valid) return setErr(`Split amounts (${formatMoney(st.sum)}) must equal paying total (${formatMoney(payAmtNum)}).`);
      if (st.upiShare > 0 && !config?.upiId) return setErr("Clinic UPI ID is not configured in Admin Settings.");
      if (paymentMethod === "split") splitPayload = { cash: st.cash, upi_qr: st.upi_qr, card: st.card };
    }

    setSaving(true);
    try {
      await patientsApi.createInvoice(patient.id, {
        ...commonPayload,
        collectNow: withPayment,
        ...(withPayment
          ? {
              paymentAmount: payAmtNum,
              paidDate,
              paymentMethod,
              ...(splitPayload ? { paymentSplit: splitPayload } : {}),
              paymentReference: paymentReference.trim() || undefined,
              paymentNote: paymentNote.trim() || undefined,
            }
          : {}),
        idempotencyKey: idemKey,
      });
      onSaved();
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} maxWidth="max-w-4xl" label={isEdit ? "Edit Invoice" : "Add Invoice"}>
      <div className="max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">
              {isEdit ? `Edit ${invoice.invoiceNumber}` : "Add Invoice"} · {patient.fullName} ({patient.patientCode})
            </h3>
            <p className="text-xs text-slate-500">
              {isEdit ? "Fix procedures, dates, discount, or recorded installment details" : "Flexible Invoice Date & Phase-Wise Partial / Full / Split Payment"}
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100">
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>

        {err && <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">{err}</div>}

        <div className="grid gap-3 sm:grid-cols-4 bg-slate-50 p-3 rounded-2xl">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Invoice Date (Flexible)</label>
            <input type="date" value={invoiceDate} onChange={(e) => { setInvoiceDate(e.target.value); if (!collectMode) setPaidDate(e.target.value); }} className="w-full rounded-xl border bg-white px-2.5 py-1.5 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Department</label>
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full rounded-xl border bg-white px-2.5 py-1.5 text-sm">
              <option value="Dental">Dental</option>
              <option value="Skin">Skin</option>
              <option value="General">General</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Doctor</label>
            <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="w-full rounded-xl border bg-white px-2.5 py-1.5 text-sm">
              <option value="">Clinic / General</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Discount (Max {maxDisc}%)</label>
            <div className="flex">
              <input
                type="number"
                min="0"
                max={discountType === "percent" ? maxDisc : maxAllowedAmt || undefined}
                step="any"
                disabled={maxDisc === 0}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full min-w-0 rounded-l-xl border bg-white px-2.5 py-1.5 text-sm outline-none disabled:bg-slate-100"
              />
              <select
                disabled={maxDisc === 0}
                value={discountType}
                onChange={(e) => {
                  setDiscountType(e.target.value);
                  setDiscountValue("0");
                }}
                className="cursor-pointer rounded-r-xl border border-l-0 bg-slate-100 px-2 py-1.5 text-sm font-bold text-slate-700 outline-none disabled:bg-slate-100"
              >
                <option value="percent">%</option>
                <option value="amount">₹</option>
              </select>
            </div>
            {discAmt > 0 && (
              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                -{formatMoney(discAmt)} ({discPct}%)
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3">
            {!collectMode ? (
              <>
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100">
                  <div className="flex justify-between px-3 py-2 text-xs font-extrabold bg-slate-50">
                    <span>Items ({items.length})</span>
                    <span>
                      {discAmt > 0 ? `Subtotal ${formatMoney(subtotal)} − ${formatMoney(discAmt)} · ` : ""}
                      Grand Total: {formatMoney(grandTotal)}
                    </span>
                  </div>
                  {!items.length ? (
                    <p className="p-6 text-center text-xs text-slate-400">Pick procedures from the right panel or add custom item below.</p>
                  ) : (
                    items.map((it) => (
                      <div key={it.key} className="grid grid-cols-12 items-center gap-2 p-2.5 text-xs">
                        <span className="col-span-5 font-bold truncate">{it.name}</span>
                        <input
                          type="number"
                          min="0.5"
                          step="0.5"
                          value={it.quantity}
                          onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, quantity: e.target.value } : x)))}
                          className="col-span-2 rounded-lg border px-2 py-1"
                        />
                        <input
                          type="number"
                          disabled={it.lockedPrice}
                          value={it.unitPrice}
                          onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, unitPrice: e.target.value } : x)))}
                          className="col-span-2 rounded-lg border px-2 py-1 disabled:bg-slate-100"
                        />
                        <span className="col-span-2 text-right font-extrabold">{formatMoney(Number(it.quantity || 0) * Number(it.unitPrice || 0))}</span>
                        <button type="button" onClick={() => setItems((p) => p.filter((x) => x.key !== it.key))} className="col-span-1 text-rose-600 font-bold cursor-pointer">
                          ×
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex gap-2">
                  <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Custom item name..." className="flex-1 rounded-xl border px-3 py-1.5 text-xs" />
                  <input type="number" min="0" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} placeholder="₹ Price" className="w-24 rounded-xl border px-2.5 py-1.5 text-xs" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customName.trim()) return;
                      addItem({ name: customName.trim(), category: "Procedure", unitPrice: Number(customPrice || 0) });
                      setCustomName("");
                      setCustomPrice("");
                    }}
                    className="cursor-pointer rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    + Add
                  </button>
                </div>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" className="w-full rounded-xl border px-3 py-2 text-xs" />

                {isEdit && editPayments.length > 0 && (
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold uppercase text-indigo-900">Recorded Payments ({editPayments.length})</span>
                      <span className={editedPaidTotal > grandTotal + 0.01 ? "font-extrabold text-rose-700" : "font-bold text-emerald-700"}>
                        Paid {formatMoney(editedPaidTotal)} · Due {formatMoney(Math.max(0, grandTotal - editedPaidTotal))}
                      </span>
                    </div>
                    {editPayments.map((pm, idx) => (
                      <div key={pm.id || idx} className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-indigo-700">{pm.paymentNumber}</span>
                          <div className="flex items-center gap-2">
                            <input
                              type="date"
                              value={pm.paidDate}
                              onChange={(e) => setEditPayments((p) => p.map((x, i) => (i === idx ? { ...x, paidDate: e.target.value } : x)))}
                              className="rounded-lg border px-2 py-1 text-xs"
                            />
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={pm.amount}
                              onChange={(e) => setEditPayments((p) => p.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))}
                              className="w-24 rounded-lg border px-2 py-1 text-xs font-bold"
                            />
                          </div>
                        </div>
                        <PaymentMethodAndSplit
                          paymentMethod={pm.paymentMethod}
                          onMethodChange={(m) => setEditPayments((p) => p.map((x, i) => (i === idx ? { ...x, paymentMethod: m } : x)))}
                          amount={pm.amount}
                          splitValues={pm.paymentSplit}
                          onSplitChange={(sp) => setEditPayments((p) => p.map((x, i) => (i === idx ? { ...x, paymentSplit: sp } : x)))}
                          config={config}
                          qrNote={`${invoice.invoiceNumber} (${pm.paymentNumber})`}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            value={pm.note}
                            onChange={(e) => setEditPayments((p) => p.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)))}
                            placeholder="Sitting note"
                            className="rounded-lg border px-2 py-1 text-xs"
                          />
                          <input
                            value={pm.paymentReference}
                            onChange={(e) => setEditPayments((p) => p.map((x, i) => (i === idx ? { ...x, paymentReference: e.target.value } : x)))}
                            placeholder="UTR / Ref"
                            className="rounded-lg border px-2 py-1 text-xs"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                <p className="text-xs font-extrabold uppercase text-emerald-800">Phase 1 Payment (Full, Partial, or Split of {formatMoney(grandTotal)})</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Amount Paying Now (₹)</label>
                    <input type="number" min="1" max={grandTotal} step="any" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} className="w-full rounded-xl border bg-white px-2.5 py-1.5 text-sm font-bold" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Payment Date (Flexible)</label>
                    <input type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} className="w-full rounded-xl border bg-white px-2.5 py-1.5 text-sm" />
                  </div>
                </div>
                <PaymentMethodAndSplit
                  paymentMethod={paymentMethod}
                  onMethodChange={setPaymentMethod}
                  amount={payAmtNum}
                  splitValues={paymentSplit}
                  onSplitChange={setPaymentSplit}
                  config={config}
                  qrNote={`${patient.patientCode} ${patient.fullName}`}
                />
                <p className="text-xs font-bold text-amber-700">
                  Remaining Due after this payment: {formatMoney(Math.max(0, grandTotal - payAmtNum))}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input value={paymentNote} onChange={(e) => setPaymentNote(e.target.value)} placeholder="Sitting note (Phase 1)" className="rounded-xl border bg-white px-3 py-1.5 text-xs" />
                  <input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="UTR / Ref (optional)" className="rounded-xl border bg-white px-3 py-1.5 text-xs" />
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
            <p className="text-xs font-extrabold text-slate-800">Add Procedures</p>
            <input value={pickerSearch} onChange={(e) => setPickerSearch(e.target.value)} placeholder="Search procedures..." className="w-full rounded-xl border bg-white px-2.5 py-1.5 text-xs" />
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {services
                .filter((s) => !pickerSearch.trim() || s.name.toLowerCase().includes(pickerSearch.trim().toLowerCase()))
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={collectMode}
                    onClick={() => addItem({ serviceId: s.id, name: s.name, category: "Procedure", unitPrice: s.defaultFee })}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border bg-white px-3 py-2 text-left text-xs hover:border-indigo-300"
                  >
                    <span className="font-bold text-slate-800">{s.name}</span>
                    <span className="font-extrabold text-emerald-700">{formatMoney(s.defaultFee)}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
          <button type="button" onClick={onClose} className="cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold text-slate-600">
            Cancel
          </button>
          {!collectMode ? (
            isEdit ? (
              <button type="button" disabled={saving || !items.length} onClick={() => submitInvoice(false)} className="cursor-pointer rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700">
                {saving ? "Saving..." : "Save Changes"}
              </button>
            ) : (
              <>
                <button type="button" disabled={saving || !items.length} onClick={() => submitInvoice(false)} className="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700">
                  Save (Due Later)
                </button>
                <button
                  type="button"
                  disabled={!items.length}
                  onClick={() => {
                    setPaymentAmount(String(grandTotal));
                    setPaidDate(invoiceDate || dateKey(new Date()));
                    setCollectMode(true);
                  }}
                  className="cursor-pointer rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  Save &amp; Accept Payment
                </button>
              </>
            )
          ) : (
            <>
              <button type="button" onClick={() => setCollectMode(false)} className="cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold">
                Back
              </button>
              <button type="button" disabled={saving} onClick={() => submitInvoice(true)} className="cursor-pointer rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white">
                {saving ? "Saving..." : `Confirm & Collect ${formatMoney(payAmtNum)}`}
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

function EmpAcceptPaymentModal({ invoice, patient, config, onClose, onSaved }) {
  const nextNum = (invoice?.payments?.length || 0) + 1;
  const [amount, setAmount] = useState(String(invoice?.balanceDue || 0));
  const [paidDate, setPaidDate] = useState(() => dateKey(new Date()));
  const [paymentMethod, setPaymentMethod] = useState("upi_qr");
  const [paymentSplit, setPaymentSplit] = useState({ cash: "0", upi_qr: "0", card: "0" });
  const [paymentReference, setPaymentReference] = useState("");
  const [note, setNote] = useState(`Phase ${nextNum} Sitting`);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [idemKey] = useState(() =>
    crypto.randomUUID ? `emppay-${crypto.randomUUID()}` : `emppay-${Date.now()}-${Math.random()}`,
  );

  const payAmt = round2(Math.max(0, Number(amount || 0)));

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (payAmt <= 0 || payAmt > Number(invoice.balanceDue || 0) + 0.01) {
      return setErr(`Enter an amount between ₹1 and ${formatMoney(invoice.balanceDue)}.`);
    }
    const st = computeSplitState(paymentMethod, payAmt, paymentSplit);
    if (!st.valid) return setErr(`Split amounts (${formatMoney(st.sum)}) must equal ${formatMoney(payAmt)}.`);
    if (st.upiShare > 0 && !config?.upiId) return setErr("Clinic UPI ID is not configured.");
    setSaving(true);
    try {
      await patientsApi.acceptPayment(invoice.id, {
        amount: payAmt,
        paidDate,
        paymentMethod,
        ...(paymentMethod === "split" ? { paymentSplit: { cash: st.cash, upi_qr: st.upi_qr, card: st.card } } : {}),
        paymentReference: paymentReference.trim() || undefined,
        note: note.trim() || undefined,
        idempotencyKey: idemKey,
      });
      onSaved();
      onClose();
    } catch (error) {
      setErr(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} maxWidth="max-w-md" label="Accept Payment">
      <form onSubmit={submit} className="max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl space-y-4">
        <div className="flex justify-between items-center border-b pb-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Collect Installment · {invoice.invoiceNumber}</h3>
            <p className="text-xs text-slate-500">Pending Due: {formatMoney(invoice.balanceDue)}</p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1 text-slate-400">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        {err && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{err}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold">Payment Date (Flexible)</label>
            <input type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} className="w-full rounded-xl border px-2.5 py-1.5 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Amount (₹)</label>
            <input type="number" min="1" max={invoice.balanceDue} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border px-2.5 py-1.5 text-sm font-bold" />
          </div>
        </div>
        <PaymentMethodAndSplit
          paymentMethod={paymentMethod}
          onMethodChange={setPaymentMethod}
          amount={payAmt}
          splitValues={paymentSplit}
          onSplitChange={setPaymentSplit}
          config={config}
          qrNote={`${invoice.invoiceNumber} (${patient.patientCode})`}
        />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sitting / Phase Note" className="w-full rounded-xl border px-3 py-2 text-xs" />
        <input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="UTR / Ref (optional)" className="w-full rounded-xl border px-3 py-2 text-xs" />
        <button type="submit" disabled={saving} className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-2.5 text-sm font-bold text-white">
          {saving ? "Recording..." : `Record Payment (${formatMoney(payAmt)})`}
        </button>
      </form>
    </Modal>
  );
}

export default function PatientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useApp();

  const [tab, setTab] = useState("invoices");
  const [config, setConfig] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [showEdit, setShowEdit] = useState(false);
  const [showAddInvoice, setShowAddInvoice] = useState(false);
  const [editInv, setEditInv] = useState(null);
  const [payInv, setPayInv] = useState(null);
  const [waInv, setWaInv] = useState(null);

  // Notes, consents, files quick inputs
  const [noteText, setNoteText] = useState("");
  const [noteDate, setNoteDate] = useState(() => dateKey(new Date()));
  const [fTitle, setFTitle] = useState("");
  const [fDate, setFDate] = useState(() => dateKey(new Date()));
  const [fCat, setFCat] = useState("X-Ray");
  const [fFile, setFFile] = useState(null);
  const [cTitle, setCTitle] = useState("Procedure Informed Consent");
  const [cDate, setCDate] = useState(() => dateKey(new Date()));

  useEffect(() => {
    let cancelled = false;
    Promise.all([patientsApi.config(), patientsApi.get(id)])
      .then(([cfg, detail]) => {
        if (cancelled) return;
        setConfig(cfg);
        setData(detail);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load patient"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  if (loading && !data) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }
  if (error && !data) {
    return <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  }

  const patient = data?.patient;
  if (!patient) return null;
  const invoices = data?.invoices || [];
  const timeline = data?.timeline || [];
  const stats = patient.stats || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/patients" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-indigo-700">
          <Icon name="chevronLeft" className="h-4 w-4" /> Back to Patients
        </Link>
        <div className="flex flex-wrap gap-2">
          {user?.canManageAppointments && (
            <>
              <button
                type="button"
                onClick={() => navigate(`/appointments?patientId=${encodeURIComponent(patient.id)}&patientName=${encodeURIComponent(patient.fullName)}&patientPhone=${encodeURIComponent(patient.phone || "")}`)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                Book Appointment
              </button>
              <button
                type="button"
                onClick={() => navigate(`/consultations?patientId=${encodeURIComponent(patient.id)}&patientName=${encodeURIComponent(patient.fullName)}&patientPhone=${encodeURIComponent(patient.phone || "")}`)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                Add Consultation
              </button>
            </>
          )}
          <button type="button" onClick={() => setShowAddInvoice(true)} className="cursor-pointer rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white">
            + Add Invoice
          </button>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {patient.photoUrl ? (
              <img src={assetUrl(patient.photoUrl)} alt={patient.fullName} className="h-16 w-16 rounded-2xl object-cover border" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100 text-xl font-extrabold text-indigo-700">
                {patient.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold text-slate-900">{patient.fullName}</h1>
                <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-extrabold text-indigo-700">{patient.patientCode}</span>
              </div>
              <p className="text-xs text-slate-500">
                {patient.gender} · {patient.age != null ? `${patient.age}y` : "—"} · {patient.phone}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl bg-slate-50 px-3 py-1.5 text-right text-xs">
              <span className="block text-[10px] font-bold uppercase text-slate-400">Billed</span>
              <b>{formatMoney(stats.totalBilled || 0)}</b>
            </div>
            <div className="rounded-xl bg-emerald-50 px-3 py-1.5 text-right text-xs text-emerald-800">
              <span className="block text-[10px] font-bold uppercase">Paid</span>
              <b>{formatMoney(stats.totalPaid || 0)}</b>
            </div>
            <div className="rounded-xl bg-rose-50 px-3 py-1.5 text-right text-xs text-rose-800">
              <span className="block text-[10px] font-bold uppercase">Pending Due</span>
              <b>{formatMoney(stats.pendingDue || 0)}</b>
            </div>
            <button type="button" onClick={() => setShowEdit(true)} className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold">
              Edit Profile
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {[
            { key: "invoices", label: `Invoices & Payments (${invoices.length})` },
            { key: "overview", label: "Overview" },
            { key: "timeline", label: "Timeline" },
            { key: "notes", label: `Notes (${patient.clinicalNotes?.length || 0})` },
            { key: "consents", label: `Consents (${patient.consents?.length || 0})` },
            { key: "files", label: `Files (${patient.files?.length || 0})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold ${tab === t.key ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "invoices" && (
        <div className="space-y-4">
          {!invoices.length ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              No invoices yet. Click <b>+ Add Invoice</b> to create a treatment bill and accept full or partial sitting payments.
            </div>
          ) : (
            invoices.map((invDoc) => (
              <div key={invDoc.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-indigo-700">{invDoc.invoiceNumber}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase">{invDoc.paymentStatus}</span>
                      <span className="text-xs text-slate-500">Date: {invDoc.invoiceDate}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{invDoc.items.map((i) => `${i.name} (${formatMoney(i.lineTotal)})`).join(" · ")}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-right text-xs mr-1">
                      <p>Total <b>{formatMoney(invDoc.grandTotal)}</b> · Paid <b className="text-emerald-700">{formatMoney(invDoc.paidAmount)}</b></p>
                      <p className="font-extrabold text-rose-700">Due: {formatMoney(invDoc.balanceDue)}</p>
                    </div>
                    {invDoc.status === "active" && invDoc.balanceDue > 0 && (
                      <button type="button" onClick={() => setPayInv(invDoc)} className="cursor-pointer rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700">
                        Accept Payment
                      </button>
                    )}
                    {invDoc.status === "active" && (
                      <button type="button" onClick={() => setEditInv(invDoc)} className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                        <Icon name="edit" className="h-3.5 w-3.5" /> Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        exportPatientInvoicePdf({
                          clinicName: config?.clinicName || "DNA Skin & Dental Clinic",
                          preparedBy: user?.name || "Clinic Staff",
                          patient,
                          invoice: invDoc,
                        })
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      title="Download Receipt PDF"
                    >
                      <Icon name="download" className="h-3.5 w-3.5" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        printPatientInvoiceReceipt({
                          clinicName: config?.clinicName || "DNA Skin & Dental Clinic",
                          preparedBy: user?.name || "Clinic Staff",
                          patient,
                          invoice: invDoc,
                        })
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                      title="Print Invoice Receipt"
                    >
                      <Icon name="printer" className="h-3.5 w-3.5" /> Print
                    </button>
                    <button
                      type="button"
                      onClick={() => setWaInv(invDoc)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                      title="Send Invoice & PDF via WhatsApp Web"
                    >
                      <Icon name="whatsapp" className="h-3.5 w-3.5" /> WhatsApp
                    </button>
                  </div>
                </div>
                {invDoc.payments?.length > 0 && (
                  <div className="space-y-1 text-xs">
                    {invDoc.payments.map((pm) => (
                      <div key={pm.id} className="flex flex-wrap items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                        <span>
                          <b>{pm.paymentNumber}</b> · {pm.paidDate} · {formatInvoiceMethodLabel(pm, true)}
                          {pm.note ? ` · ${pm.note}` : ""}
                        </span>
                        <span className="font-extrabold text-emerald-700">{formatMoney(pm.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "overview" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
            <h3 className="text-sm font-extrabold text-slate-900">Contact &amp; Address</h3>
            <p><b>Phone:</b> {patient.phone} {patient.secondaryPhone ? `/ ${patient.secondaryPhone}` : ""}</p>
            <p><b>Email:</b> {patient.email || "—"}</p>
            <p><b>Address:</b> {[patient.address, patient.locality, patient.city, patient.zipCode].filter(Boolean).join(", ") || "—"}</p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
            <h3 className="text-sm font-extrabold text-slate-900">Medical Alerts</h3>
            {patient.medicalAlerts?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {patient.medicalAlerts.map((al) => (
                  <span key={al} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">{al}</span>
                ))}
              </div>
            ) : <p className="text-slate-400">No alerts recorded.</p>}
            {patient.otherHistory && <p className="pt-2 text-slate-700">{patient.otherHistory}</p>}
          </div>
        </div>
      )}

      {tab === "timeline" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
          {!timeline.length ? (
            <p className="text-xs text-slate-400">No timeline entries yet.</p>
          ) : (
            timeline.map((ev) => (
              <div key={ev.id} className="flex items-start justify-between border-b border-slate-100 pb-2 text-xs">
                <div>
                  <p className="font-bold text-slate-900">{ev.title}</p>
                  <p className="text-slate-500">{ev.subtitle}</p>
                </div>
                <span className="font-bold text-indigo-600">{ev.date}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "notes" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!noteText.trim()) return;
              await patientsApi.addNote(patient.id, { text: noteText.trim(), category: "Clinical", recordedDate: noteDate });
              setNoteText("");
              setReloadKey((k) => k + 1);
            }}
            className="flex flex-wrap gap-2"
          >
            <input type="date" value={noteDate} onChange={(e) => setNoteDate(e.target.value)} className="rounded-xl border px-3 py-2 text-xs" />
            <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add clinical / follow-up note..." className="flex-1 rounded-xl border px-3 py-2 text-xs" />
            <button type="submit" className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white">Add Note</button>
          </form>
          <div className="space-y-2 text-xs">
            {(patient.clinicalNotes || []).map((n) => (
              <div key={n.id} className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-700">{n.recordedDate} · {n.createdByName}</p>
                <p className="text-slate-600">{n.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "consents" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cTitle.trim()) return;
              await patientsApi.addConsent(patient.id, { title: cTitle.trim(), consentDate: cDate, signedByPatient: true });
              setReloadKey((k) => k + 1);
            }}
            className="flex flex-wrap gap-2"
          >
            <input type="date" value={cDate} onChange={(e) => setCDate(e.target.value)} className="rounded-xl border px-3 py-2 text-xs" />
            <input value={cTitle} onChange={(e) => setCTitle(e.target.value)} className="flex-1 rounded-xl border px-3 py-2 text-xs" />
            <button type="submit" className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white">Record Signed Consent</button>
          </form>
          <div className="space-y-2 text-xs">
            {(patient.consents || []).map((c) => (
              <div key={c.id} className="rounded-xl bg-slate-50 p-3 flex justify-between">
                <span className="font-bold">{c.title}</span>
                <span className="text-emerald-700 font-bold">{c.consentDate} · Signed</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "files" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!fTitle.trim() || !fFile) return;
              await patientsApi.uploadFile(patient.id, { title: fTitle.trim(), category: fCat, fileDate: fDate }, fFile);
              setFTitle("");
              setFFile(null);
              setReloadKey((k) => k + 1);
            }}
            className="flex flex-wrap gap-2 items-center"
          >
            <input value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="File title (e.g. X-Ray)" className="rounded-xl border px-3 py-2 text-xs" />
            <select value={fCat} onChange={(e) => setFCat(e.target.value)} className="rounded-xl border px-3 py-2 text-xs">
              <option value="X-Ray">X-Ray</option>
              <option value="Before/After">Before/After</option>
              <option value="Lab Report">Lab Report</option>
              <option value="Prescription">Prescription</option>
              <option value="Other">Other</option>
            </select>
            <input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} className="rounded-xl border px-3 py-2 text-xs" />
            <input type="file" accept="image/*,application/pdf" onChange={(e) => setFFile(e.target.files?.[0] || null)} className="text-xs" />
            <button type="submit" className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white">Upload</button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2">
            {(patient.files || []).map((f) => (
              <a
                key={f.id}
                href={assetUrl(f.viewUrl)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-xl border p-3 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
              >
                <span>{f.title} ({f.category})</span>
                <span className="text-slate-500">{f.fileDate}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {showEdit && (
        <EmpPatientFormModal
          patient={patient}
          alertPresets={config?.alertPresets || []}
          onClose={() => setShowEdit(false)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}

      {showAddInvoice && (
        <EmpAddInvoiceModal
          patient={patient}
          config={config}
          onClose={() => setShowAddInvoice(false)}
          onSaved={() => {
            setTab("invoices");
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {editInv && (
        <EmpAddInvoiceModal
          patient={patient}
          config={config}
          invoice={editInv}
          onClose={() => setEditInv(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}

      {payInv && (
        <EmpAcceptPaymentModal
          invoice={payInv}
          patient={patient}
          config={config}
          onClose={() => setPayInv(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}

      {waInv && (
        <WhatsAppReceiptModal
          title={`WhatsApp Invoice · ${waInv.invoiceNumber}`}
          subtitle={`${patient.fullName} (${patient.patientCode})`}
          initialPhone={patient.phone || ""}
          initialMessage={buildInvoiceWhatsAppMessage({
            clinicName: config?.clinicName || "DNA Skin & Dental Clinic",
            patient,
            invoice: waInv,
          })}
          defaultFilename={`${waInv.invoiceNumber || "INVOICE"}-${patient.patientCode}.pdf`}
          buildPdfBlob={() =>
            exportPatientInvoicePdf({
              clinicName: config?.clinicName || "DNA Skin & Dental Clinic",
              preparedBy: user?.name || "Clinic Staff",
              patient,
              invoice: waInv,
              returnBlob: true,
            })
          }
          onClose={() => setWaInv(null)}
        />
      )}
    </div>
  );
}
