import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "../api/axios";
import { leavesApi } from "../api/services";
import { useApp } from "../context/appContext";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";

const LEAVE_LABELS = {
  casual: "Casual Leave",
  sick: "Sick Leave",
  earned: "Earned Leave",
  unpaid: "Unpaid Leave",
  emergency: "Emergency Leave",
};

const STATUS_BADGE = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
  cancelled: "bg-slate-100 text-slate-600 ring-slate-200",
};

function todayKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${m.year}-${m.month}-${m.day}`;
}

export default function Leaves() {
  const { activeBranchId } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState("");

  const reload = useCallback(() => {
    setError("");
    setLoading(true);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    leavesApi
      .my()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load leave requests."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const handleCancel = async (lv) => {
    if (!window.confirm(`Cancel leave request ${lv.requestNumber}?`)) return;
    setBusyId(lv.id);
    try {
      await leavesApi.cancel(lv.id);
      reload();
    } catch (err) {
      window.alert(errorMessage(err, "Could not cancel leave request."));
    } finally {
      setBusyId("");
    }
  };

  const summary = data?.summary || { pending: 0, approved: 0, rejected: 0, cancelled: 0, approvedDays: 0 };
  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Leave Requests</h2>
          <p className="text-xs text-slate-500">
            Apply for full-day or half-day leave; Admin approvals reflect automatically on your attendance &amp; salary.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-md shadow-indigo-500/25 hover:from-indigo-700 hover:to-violet-700"
        >
          <Icon name="plus" className="h-4 w-4" /> Apply for Leave
        </button>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pending Approval</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-700 tabular-nums">{summary.pending}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Approved Leaves</p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums">{summary.approved}</p>
          <p className="text-[11px] text-slate-500">{summary.approvedDays} total day(s)</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Rejected</p>
          <p className="mt-1.5 text-2xl font-extrabold text-rose-700 tabular-nums">{summary.rejected}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Cancelled</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-700 tabular-nums">{summary.cancelled}</p>
        </div>
      </div>

      {loading && !data ? (
        <div className="card py-12"><Spinner label="Loading leave requests…" /></div>
      ) : error ? (
        <div className="card"><ErrorState message={error} onRetry={reload} /></div>
      ) : items.length === 0 ? (
        <div className="card p-10 text-center">
          <Icon name="plane" className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-extrabold text-slate-900">No leave requests yet</h3>
          <p className="mt-1 text-xs text-slate-500">Apply for leave anytime and track Admin approval status here.</p>
        </div>
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3">Request #</th>
                  <th className="px-4 py-3">Type &amp; Dates</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((lv) => (
                  <tr key={lv.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-extrabold text-indigo-700">{lv.requestNumber}</td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-bold text-slate-800">
                        {LEAVE_LABELS[lv.leaveType] || lv.leaveType} ·{" "}
                        {lv.duration === "half_day" ? "Half Day" : `${lv.daysCount} day(s)`}
                      </p>
                      <p className="text-slate-500">
                        {lv.fromDate}{lv.toDate !== lv.fromDate ? ` → ${lv.toDate}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">{lv.reason}</td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ring-1 ${STATUS_BADGE[lv.status] || STATUS_BADGE.pending}`}>
                        {lv.status}
                      </span>
                      {lv.status === "approved" && (
                        <p className={`mt-1 text-[11px] font-bold ${lv.isPaid ? "text-emerald-700" : "text-slate-500"}`}>
                          {lv.isPaid ? "Paid Leave" : "Unpaid Leave"}
                        </p>
                      )}
                      {lv.status === "rejected" && lv.reviewNote && (
                        <p className="mt-1 text-[11px] text-rose-600">{lv.reviewNote}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {lv.status === "pending" ? (
                        <button
                          type="button"
                          disabled={busyId === lv.id}
                          onClick={() => handleCancel(lv)}
                          className="cursor-pointer rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">{lv.reviewedByName || "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="max-w-lg" label="Apply for Leave">
        {modalOpen && (
          <ApplyLeaveModalBody
            branchId={activeBranchId}
            onClose={() => setModalOpen(false)}
            onSaved={() => {
              setModalOpen(false);
              reload();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function ApplyLeaveModalBody({ branchId, onClose, onSaved }) {
  const [leaveType, setLeaveType] = useState("casual");
  const [duration, setDuration] = useState("full_day");
  const [fromDate, setFromDate] = useState(() => todayKey());
  const [toDate, setToDate] = useState(() => todayKey());
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!reason.trim() || reason.trim().length < 3) return setError("Please enter a leave reason (min 3 characters).");
    const effectiveTo = duration === "half_day" ? fromDate : toDate;
    if (effectiveTo < fromDate) return setError("To Date cannot be earlier than From Date.");

    setSaving(true);
    try {
      await leavesApi.apply({
        branchId,
        leaveType,
        duration,
        fromDate,
        toDate: effectiveTo,
        reason: reason.trim(),
      });
      await onSaved();
    } catch (err) {
      setError(errorMessage(err, "Could not apply for leave."));
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[28px] bg-white shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Apply for Leave</h3>
          <p className="text-xs text-slate-500">Request will be sent to Admin for approval</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
        >
          <Icon name="x" className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
        {error && (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">{error}</p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Leave Type *</label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            >
              {Object.entries(LEAVE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>{lbl}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Duration *</label>
            <select
              value={duration}
              onChange={(e) => {
                setDuration(e.target.value);
                if (e.target.value === "half_day") setToDate(fromDate);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            >
              <option value="full_day">Full Day</option>
              <option value="half_day">Half Day</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">From Date *</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                if (duration === "half_day" || toDate < e.target.value) setToDate(e.target.value);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">To Date *</label>
            <input
              type="date"
              disabled={duration === "half_day"}
              min={fromDate}
              value={duration === "half_day" ? fromDate : toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 disabled:bg-slate-100"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">Reason *</label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for leave..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
            required
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Icon name="check" className="h-4 w-4" /> {saving ? "Submitting…" : "Apply for Leave"}
          </button>
        </div>
      </form>
    </div>
  );
}
