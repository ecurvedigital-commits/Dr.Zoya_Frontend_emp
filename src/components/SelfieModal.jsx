import { useState } from "react";
import Modal from "./Modal";
import Icon from "./Icon";
import CameraSelfiePanel from "./CameraSelfiePanel";
import { formatTime } from "../utils/attendance";

/**
 * Camera popup used for punch in. Awaits onConfirm(photoDataUrl, location),
 * then shows a success state; if it throws, the error is shown and the user can retry.
 */
export default function SelfieModal({ open, onClose, onConfirm, title = "Selfie Verification", actionLabel = "Confirm Punch In" }) {
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-xl" label={title}>
      {open && <SelfieBody onClose={onClose} onConfirm={onConfirm} title={title} actionLabel={actionLabel} />}
    </Modal>
  );
}

function SelfieBody({ onClose, onConfirm, title, actionLabel }) {
  const [photo, setPhoto] = useState("");
  const [done, setDone] = useState(null);

  async function handleConfirm(capturedPhoto, location) {
    const rec = await onConfirm(capturedPhoto, location);
    setDone(rec || { in: new Date().toISOString(), inLocation: location });
  }

  if (done) {
    return (
      <div className="overflow-hidden rounded-[28px] bg-white p-8 text-center shadow-2xl sm:p-10">
        <div className="relative mx-auto grid h-28 w-28 place-items-center">
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-emerald-400/40" />
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-emerald-400/30 [animation-delay:0.8s]" />
          <div className="animate-pop relative h-28 w-28 overflow-hidden rounded-full ring-4 ring-emerald-400 ring-offset-4">
            <img src={photo} alt="Your verified selfie" className="h-full w-full object-cover" />
          </div>
          <span className="animate-pop absolute -bottom-1 -right-1 grid h-10 w-10 place-items-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-white [animation-delay:0.25s]">
            <Icon name="check" className="h-5 w-5" strokeWidth={3} />
          </span>
        </div>
        <h3 className="animate-fade-up mt-7 text-2xl font-extrabold tracking-tight text-slate-900 [animation-delay:0.3s]">
          Punched in successfully!
        </h3>
        <p className="animate-fade-up mt-2 text-sm text-slate-500 [animation-delay:0.4s]">
          Your punch-in time{" "}
          <span className="font-bold text-emerald-600">{formatTime(done.in)}</span> has been recorded.
        </p>
        {done.inLocation?.address && (
          <p className="animate-fade-up mt-1 inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-500 [animation-delay:0.45s]">
            <Icon name="mapPin" className="h-3.5 w-3.5 text-emerald-600" />
            {done.inLocation.address}
          </p>
        )}
        <div className="animate-fade-up mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-slate-100 [animation-delay:0.5s]">
          <span className="animate-grow-x block h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-400 to-teal-500" />
        </div>
        <p className="mt-3 text-xs font-medium text-slate-400">Opening your dashboard…</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[28px] bg-white shadow-2xl">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-md shadow-indigo-500/30">
            <Icon name="camera" className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-400">
              {photo ? "Step 2 of 2 · Review your photo & location" : "Step 1 of 2 · Capture selfie with auto-location"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>

      <div className="p-4 sm:p-6">
        <CameraSelfiePanel
          actionLabel={actionLabel}
          confirmTone="emerald"
          photoState={photo}
          onPhotoChange={setPhoto}
          onConfirm={handleConfirm}
        />
      </div>
    </div>
  );
}
