import { useState } from "react";
import Modal from "./Modal";
import Icon from "./Icon";
import useNow from "../hooks/useNow";
import { useApp } from "../context/appContext";
import { errorMessage } from "../api/axios";
import { formatDuration, formatMinutes, formatTime, statusForMinutes, statusMeta, workedMs } from "../utils/attendance";

const WARNINGS = {
  short_leave: "This will be marked as a Short Leave (SL).",
  half_day: "This will be marked as a Half Day.",
  absent: "This will be marked as Absent.",
};

export default function PunchOutModal({ open, onClose, onConfirm, record }) {
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-md" label="Confirm punch out">
      {open && <PunchOutBody onClose={onClose} onConfirm={onConfirm} record={record} />}
    </Modal>
  );
}

function PunchOutBody({ onClose, onConfirm, record }) {
  const now = useNow();
  const { shift } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const ms = workedMs(record, now.getTime());
  const minutes = Math.floor(ms / 60000);
  const outcome = statusForMinutes(minutes, shift);
  const warning = WARNINGS[outcome];

  async function confirm() {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await onConfirm();
    } catch (err) {
      setError(errorMessage(err, "Punch out failed. Please try again."));
      setSubmitting(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-[28px] bg-white shadow-2xl">
      <div className="relative overflow-hidden bg-gradient-to-br from-rose-500 via-pink-500 to-orange-400 px-6 pb-8 pt-7 text-white">
        <div className="bg-grid absolute inset-0 opacity-60" />
        <div className="relative flex items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
            <Icon name="punchOut" className="h-7 w-7" />
          </span>
          <div>
            <h3 className="text-xl font-extrabold">Punch out now?</h3>
            <p className="text-sm text-white/80">This will close your shift for today.</p>
          </div>
        </div>
      </div>
      <div className="-mt-4 grid grid-cols-3 gap-2 px-5">
        {[
          ["Punch in", formatTime(record?.in)],
          ["Punch out", formatTime(now)],
          ["Worked", formatDuration(ms)],
        ].map(([k, v]) => (
          <div key={k} className="relative rounded-2xl bg-white p-3 text-center shadow-lg ring-1 ring-slate-100">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</p>
            <p className="mt-1 text-sm font-extrabold tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </div>

      <div className="px-5 pt-5">
        {warning ? (
          <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-xs text-amber-800 ring-1 ring-amber-200">
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <span className="font-bold">{warning}</span> A full day needs {formatMinutes(shift.fullDayMinutes)} including the{" "}
              {shift.breakMinutes}-minute break. You still need {formatMinutes(Math.max(0, shift.fullDayMinutes - minutes))}.
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <Icon name="check" className="h-4 w-4 shrink-0" strokeWidth={2.6} />
            Shift complete — this day counts as a {statusMeta(outcome).label.toLowerCase()}.
          </div>
        )}
        {error && (
          <p className="animate-fade-up mt-3 flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200" role="alert">
            <Icon name="alert" className="h-4 w-4 shrink-0" /> {error}
          </p>
        )}
      </div>

      <div className="flex gap-3 p-5">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="min-h-12 flex-1 cursor-pointer rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={submitting}
          className="inline-flex min-h-12 flex-[1.4] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 text-sm font-bold text-white shadow-lg shadow-rose-500/30 transition hover:shadow-rose-500/50 active:scale-[0.98] disabled:cursor-wait disabled:opacity-80"
        >
          {submitting && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
          {submitting ? "Punching out…" : "Yes, Punch Out"}
        </button>
      </div>
    </div>
  );
}
