import { useState } from "react";
import Modal from "./Modal";
import Icon from "./Icon";
import CameraSelfiePanel from "./CameraSelfiePanel";
import useNow from "../hooks/useNow";
import { useApp } from "../context/appContext";
import { formatDuration, formatMinutes, formatTime, statusForMinutes, statusMeta, workedMs } from "../utils/attendance";

const WARNINGS = {
  short_leave: "This will be marked as a Short Leave (SL).",
  half_day: "This will be marked as a Half Day.",
  absent: "This will be marked as Absent.",
};

export default function PunchOutModal({ open, onClose, onConfirm, record }) {
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-lg" label="Confirm punch out">
      {open && <PunchOutBody onClose={onClose} onConfirm={onConfirm} record={record} />}
    </Modal>
  );
}

function PunchOutBody({ onClose, onConfirm, record }) {
  const now = useNow();
  const { shift } = useApp();
  const [photo, setPhoto] = useState("");

  const ms = workedMs(record, now.getTime());
  const minutes = Math.floor(ms / 60000);
  const outcome = statusForMinutes(minutes, shift);
  const warning = WARNINGS[outcome];

  async function handleConfirm(capturedPhoto, location) {
    await onConfirm(capturedPhoto, location);
  }

  return (
    <div className="overflow-hidden rounded-[28px] bg-white shadow-2xl">
      <div className="relative overflow-hidden bg-gradient-to-br from-rose-500 via-pink-500 to-orange-400 px-6 pb-7 pt-6 text-white">
        <div className="bg-grid absolute inset-0 opacity-60" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
              <Icon name="punchOut" className="h-6 w-6" />
            </span>
            <div>
              <h3 className="text-lg font-extrabold">Punch out with selfie</h3>
              <p className="text-xs text-white/85">Capture your photo &amp; location to close your shift.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-black/20 text-white hover:bg-black/35"
            aria-label="Close"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="-mt-4 grid grid-cols-3 gap-2 px-5">
        {[
          ["Punch in", formatTime(record?.in)],
          ["Punch out", formatTime(now)],
          ["Worked", formatDuration(ms)],
        ].map(([k, v]) => (
          <div key={k} className="relative rounded-2xl bg-white p-2.5 text-center shadow-lg ring-1 ring-slate-100">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </div>

      <div className="px-5 pt-4">
        {warning ? (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 ring-1 ring-amber-200">
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <span className="font-bold">{warning}</span> Needs {formatMinutes(shift.fullDayMinutes)} for full day. Still{" "}
              {formatMinutes(Math.max(0, shift.fullDayMinutes - minutes))} left.
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <Icon name="check" className="h-4 w-4 shrink-0" strokeWidth={2.6} />
            Shift complete — counts as {statusMeta(outcome).label.toLowerCase()}.
          </div>
        )}
      </div>

      <div className="p-5 pt-4">
        <CameraSelfiePanel
          actionLabel="Yes, Punch Out"
          confirmTone="rose"
          allowUpload={false}
          photoState={photo}
          onPhotoChange={setPhoto}
          onConfirm={handleConfirm}
          footerPrefix={
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
          }
        />
      </div>
    </div>
  );
}
