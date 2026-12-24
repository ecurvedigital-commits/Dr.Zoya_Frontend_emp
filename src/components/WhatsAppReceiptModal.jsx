import { useMemo, useState } from "react";
import Icon from "./Icon";
import Modal from "./Modal";
import {
  buildWhatsAppWebUrl,
  canNativeSharePdfFile,
  normalizeWhatsAppPhone,
  triggerPdfDownload,
} from "../utils/whatsapp";

/**
 * Reusable WhatsApp Web + PDF Receipt sharing modal (Employee Portal).
 * Works for both Product Sales receipts and Patient Treatment invoices.
 */
export default function WhatsAppReceiptModal({
  title,
  subtitle,
  initialPhone = "",
  initialMessage = "",
  defaultFilename = "receipt.pdf",
  buildPdfBlob,
  onClose,
}) {
  const [phoneInput, setPhoneInput] = useState(initialPhone || "");
  const [message, setMessage] = useState(initialMessage || "");
  const [busyMode, setBusyMode] = useState("");
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [err, setErr] = useState("");

  const cleanPhone = useMemo(() => normalizeWhatsAppPhone(phoneInput), [phoneInput]);
  const supportsFileShare = useMemo(() => canNativeSharePdfFile(defaultFilename), [defaultFilename]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErr("Could not copy text automatically.");
    }
  };

  const handleDownloadOnly = async () => {
    if (!buildPdfBlob) return;
    setErr("");
    setStatusMsg("");
    setBusyMode("download");
    try {
      const result = await buildPdfBlob();
      if (result?.blob) {
        triggerPdfDownload(result.blob, result.filename || defaultFilename);
        setStatusMsg(`Downloaded ${result.filename || defaultFilename}`);
      }
    } catch (e) {
      setErr(e?.message || "Could not generate PDF receipt.");
    } finally {
      setBusyMode("");
    }
  };

  const handleSharePdfDirectly = async () => {
    if (!buildPdfBlob) return;
    setErr("");
    setStatusMsg("");
    setBusyMode("share");
    try {
      const result = await buildPdfBlob();
      if (!result?.blob) throw new Error("PDF could not be generated.");
      const file = new File([result.blob], result.filename || defaultFilename, { type: "application/pdf" });
      await navigator.share({
        title: result.filename || defaultFilename,
        text: message,
        files: [file],
      });
      setStatusMsg("PDF shared successfully.");
    } catch (e) {
      if (e?.name !== "AbortError") {
        setErr(e?.message || "Direct PDF share is not supported here. Use 'Download PDF & WhatsApp Web'.");
      }
    } finally {
      setBusyMode("");
    }
  };

  const handleDownloadAndWhatsAppWeb = async () => {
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
    setStatusMsg("");
    setBusyMode("pdf_wa");
    try {
      let filename = defaultFilename;
      if (buildPdfBlob) {
        const result = await buildPdfBlob();
        if (result?.blob) {
          filename = result.filename || defaultFilename;
          triggerPdfDownload(result.blob, filename);
        }
      }
      window.open(url, "_blank", "noopener,noreferrer");
      setStatusMsg(`PDF "${filename}" downloaded & WhatsApp Web opened — attach the downloaded PDF in chat.`);
    } catch (e) {
      setErr(e?.message || "Could not prepare PDF receipt for WhatsApp Web.");
    } finally {
      setBusyMode("");
    }
  };

  const handleSendTextOnly = () => {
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
    <Modal open onClose={onClose} maxWidth="max-w-lg" label={title || "Share Receipt via WhatsApp"}>
      <div className="max-h-[92vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-emerald-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25">
              <Icon name="whatsapp" className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{title || "Share Receipt on WhatsApp"}</h3>
              <p className="text-xs text-slate-600">{subtitle || "Send formatted receipt text & PDF via WhatsApp Web"}</p>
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
          {statusMsg && (
            <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
              {statusMsg}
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

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-[11px] text-emerald-900">
            <b>PDF on WhatsApp Web:</b> Browser security prevents WhatsApp Web links from auto-attaching local files. Use{" "}
            <b>Download PDF &amp; WhatsApp Web</b> to save the PDF and open chat so you can drop/attach it directly.
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {buildPdfBlob && (
              <button
                type="button"
                disabled={Boolean(busyMode)}
                onClick={handleDownloadOnly}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Icon name="download" className="h-3.5 w-3.5" />
                {busyMode === "download" ? "Preparing PDF…" : "Download PDF"}
              </button>
            )}
            <button
              type="button"
              disabled={!cleanPhone || Boolean(busyMode)}
              onClick={handleSendTextOnly}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
            >
              Send Text Only
            </button>
            {supportsFileShare && buildPdfBlob && (
              <button
                type="button"
                disabled={Boolean(busyMode)}
                onClick={handleSharePdfDirectly}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <Icon name="whatsapp" className="h-3.5 w-3.5" />
                {busyMode === "share" ? "Sharing PDF…" : "Share PDF"}
              </button>
            )}
            <button
              type="button"
              disabled={!cleanPhone || Boolean(busyMode)}
              onClick={handleDownloadAndWhatsAppWeb}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="whatsapp" className="h-4 w-4" />
              {busyMode === "pdf_wa" ? "Preparing PDF…" : "Download PDF & WhatsApp Web"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
