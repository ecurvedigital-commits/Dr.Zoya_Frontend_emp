import { useMemo, useState } from "react";
import Icon from "./Icon";
import Modal from "./Modal";
import { buildWhatsAppWebUrl, normalizeWhatsAppPhone } from "../utils/whatsapp";

/**
 * Reusable WhatsApp Web Receipt text sharing modal (Employee Portal).
 * Works for both Product Sales receipts and Patient Treatment invoices.
 */
export default function WhatsAppReceiptModal({
  title,
  subtitle,
  initialPhone = "",
  initialMessage = "",
  onClose,
}) {
  const [phoneInput, setPhoneInput] = useState(initialPhone || "");
  const [message, setMessage] = useState(initialMessage || "");
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState("");

  const cleanPhone = useMemo(() => normalizeWhatsAppPhone(phoneInput), [phoneInput]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErr("Could not copy text automatically.");
    }
  };

  const handleOpenWhatsAppWeb = () => {
    if (!cleanPhone) {
      setErr("Please enter a valid 10-digit WhatsApp mobile number.");
      return;
    }
    const url = buildWhatsAppWebUrl(cleanPhone, message);
    if (!url) {
      setErr("Valid WhatsApp mobile number is required.");
      return;
    }
    setErr("");
    window.open(url, "_blank", "noopener,noreferrer");
    onClose?.();
  };

  return (
    <Modal open onClose={onClose} maxWidth="max-w-lg" label={title || "Send Receipt on WhatsApp"}>
      <div className="max-h-[92vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-emerald-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25">
              <Icon name="whatsapp" className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{title || "Send Receipt on WhatsApp"}</h3>
              <p className="text-xs text-slate-600">{subtitle || "Send formatted receipt details via WhatsApp Web"}</p>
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

          <label className="block">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Patient WhatsApp Mobile Number *</span>
              {cleanPhone ? (
                <span className="text-[11px] font-bold text-emerald-700">+{cleanPhone}</span>
              ) : (
                <span className="text-[11px] font-semibold text-rose-600">Enter 10-digit mobile</span>
              )}
            </div>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="e.g. 9876543210"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10"
            />
          </label>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Receipt Message Preview (Editable)</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
              >
                <Icon name="copy" className="h-3.5 w-3.5" />
                {copied ? "Copied!" : "Copy Text"}
              </button>
            </div>
            <textarea
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-800 outline-none focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!cleanPhone}
              onClick={handleOpenWhatsAppWeb}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="whatsapp" className="h-4 w-4" />
              Open WhatsApp Web &amp; Send
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
