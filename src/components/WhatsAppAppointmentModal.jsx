import { useState } from "react";
import Icon from "./Icon";
import Modal from "./Modal";
import { appointmentsApi } from "../api/services";
import { errorMessage } from "../api/axios";
import {
  WHATSAPP_TEMPLATES,
  buildAppointmentWhatsAppMessage,
  buildWhatsAppWebUrl,
  normalizeWhatsAppPhone,
} from "../utils/whatsapp";

export default function WhatsAppAppointmentModal({ appointment, clinicName, onClose, onSent }) {
  const [templateKey, setTemplateKey] = useState("confirmation");
  const [message, setMessage] = useState(() =>
    buildAppointmentWhatsAppMessage(appointment, "confirmation", clinicName),
  );
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");

  if (!appointment) return null;

  const cleanPhone = normalizeWhatsAppPhone(appointment.patientPhone);
  const waUrl = buildWhatsAppWebUrl(appointment.patientPhone, message);

  const handleTemplateChange = (key) => {
    setTemplateKey(key);
    setMessage(buildAppointmentWhatsAppMessage(appointment, key, clinicName));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErr("Could not copy text automatically.");
    }
  };

  const handleSendWhatsAppWeb = async () => {
    if (!cleanPhone || !waUrl) {
      setErr("Valid 10-digit patient mobile number is required for WhatsApp Web.");
      return;
    }
    setErr("");
    window.open(waUrl, "_blank", "noopener,noreferrer");
    setSending(true);
    try {
      const res = await appointmentsApi.logWhatsApp(appointment.id, { templateKey });
      onSent?.(res.appointment);
      onClose();
    } catch (e) {
      setErr(errorMessage(e, "WhatsApp Web opened, but sent status could not be logged."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal open onClose={onClose} maxWidth="max-w-lg" label="Send WhatsApp via WhatsApp Web">
      <div className="rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-emerald-50/60 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25">
              <Icon name="whatsapp" className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Send WhatsApp Message</h3>
              <p className="text-xs text-slate-600">
                {appointment.patientName} ·{" "}
                {cleanPhone ? `+${cleanPhone}` : <span className="font-bold text-rose-600">Invalid / missing phone</span>}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-700"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {err && (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
              {err}
            </p>
          )}

          {appointment.whatsappSentCount > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
              <Icon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Sent <b>{appointment.whatsappSentCount}×</b>
                {appointment.whatsappLastSentByName ? ` · Last by ${appointment.whatsappLastSentByName}` : ""}
                {appointment.whatsappLastSentAt
                  ? ` on ${new Date(appointment.whatsappLastSentAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })}`
                  : ""}
              </span>
            </div>
          )}

          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-700">Message Template</p>
            <div className="grid grid-cols-3 gap-2">
              {WHATSAPP_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleTemplateChange(tpl.id)}
                  className={`cursor-pointer rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
                    templateKey === tpl.id
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Preview &amp; Edit Message
            </label>
            <textarea
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 text-xs leading-relaxed text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              {copied ? "Copied!" : "Copy Text"}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!cleanPhone || sending}
                onClick={handleSendWhatsAppWeb}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="whatsapp" className="h-4 w-4" />
                {sending ? "Opening..." : "Open WhatsApp Web & Send"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
