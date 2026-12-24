import { useCallback, useEffect, useState } from "react";
import { BASE_URL } from "../api/config";
import { errorMessage } from "../api/axios";
import { tasksApi } from "../api/services";

const API_ORIGIN = BASE_URL.replace(/\/api\/v\d+\/?$/, "");
import { useApp } from "../context/appContext";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import CameraSelfiePanel from "../components/CameraSelfiePanel";
import { ErrorState, Spinner } from "../components/Loader";

const FREQ_LABEL = {
  once: "One-Time",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

const PROOF_LABEL = {
  none: "Note / Checkbox Only",
  optional_camera: "Live Camera Optional",
  mandatory_camera: "Live Camera Mandatory",
};

const STATUS_BADGE = {
  pending: "bg-slate-100 text-slate-700 ring-slate-200",
  submitted: "bg-amber-50 text-amber-700 ring-amber-200",
  verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rework: "bg-rose-50 text-rose-700 ring-rose-200",
};

const STATUS_TEXT = {
  pending: "Pending",
  submitted: "Awaiting Admin Check",
  verified: "Verified",
  rework: "Rework Needed",
};

function currentMonthKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}`;
}

function proofFullUrl(rel) {
  if (!rel) return "";
  if (rel.startsWith("http")) return rel;
  return `${API_ORIGIN}${rel}`;
}

export default function Tasks() {
  const { refreshTasks, version } = useApp();
  const [month, setMonth] = useState(() => currentMonthKey());
  const [tab, setTab] = useState("today"); // today | monthly | all
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTask, setActiveTask] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setError("");
    setLoading(true);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    tasksApi
      .my({ month })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load your tasks."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month, version, reloadTick]);

  const counts = data?.counts || {
    rework: 0,
    pendingToday: 0,
    pendingMonthly: 0,
    submitted: 0,
    verified: 0,
    overdue: 0,
    actionNeeded: 0,
  };

  const todayAndRework = [
    ...(data?.rework || []),
    ...(data?.todayTasks || []).filter((t) => t.status !== "rework"),
  ];
  const monthlyTasks = data?.monthlyTasks || [];
  const allTasks = data?.all || [];

  const visibleList = tab === "today" ? todayAndRework : tab === "monthly" ? monthlyTasks : allTasks;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">My Daily &amp; Monthly Tasks</h2>
          <p className="text-xs text-slate-500">
            Complete assigned clinic tasks and submit live camera verification proof where required.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setLoading(true);
              setMonth(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-indigo-400"
          />
          <button
            type="button"
            onClick={() => {
              reload();
              refreshTasks();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Icon name="refresh" className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Action Needed", val: counts.actionNeeded, tone: counts.actionNeeded > 0 ? "text-indigo-700" : "text-slate-800" },
          { label: "Rework Alerts", val: counts.rework, tone: counts.rework > 0 ? "text-rose-700" : "text-slate-800" },
          { label: "Pending Today", val: counts.pendingToday, tone: "text-amber-700" },
          { label: "Monthly Pending", val: counts.pendingMonthly, tone: "text-violet-700" },
          { label: "Verified This Month", val: counts.verified, tone: "text-emerald-700" },
        ].map((k) => (
          <div key={k.label} className="card p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k.label}</p>
            <p className={`mt-1.5 text-2xl font-extrabold tabular-nums ${k.tone}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {/* Rework alert banner */}
      {counts.rework > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-rose-900">
          <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div className="text-xs">
            <p className="font-extrabold">
              {counts.rework} task{counts.rework > 1 ? "s require" : " requires"} rework from Admin verification
            </p>
            <p className="mt-0.5 text-rose-700">
              Review the Admin feedback note on the highlighted card(s) below and re-submit with live camera proof.
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "today", label: "Today & Rework", count: todayAndRework.length },
          { id: "monthly", label: "Monthly Tasks", count: monthlyTasks.length },
          { id: "all", label: "All & History", count: allTasks.length },
        ].map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                active
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>{t.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] ${active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {loading && !data ? (
        <div className="card py-12">
          <Spinner label="Loading your tasks…" />
        </div>
      ) : error ? (
        <div className="card">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : visibleList.length === 0 ? (
        <div className="card p-10 text-center">
          <Icon name="check" className="mx-auto h-10 w-10 text-emerald-500" />
          <h3 className="mt-3 text-base font-extrabold text-slate-900">No tasks in this view</h3>
          <p className="mt-1 text-xs text-slate-500">Assigned daily and monthly tasks appear here automatically.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleList.map((task) => {
            const canSubmit = task.status === "pending" || task.status === "rework";
            return (
              <article
                key={task.id}
                className={`card flex flex-col justify-between p-5 space-y-4 ${
                  task.status === "rework" ? "ring-2 ring-rose-300" : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-indigo-700 ring-1 ring-indigo-200">
                        {FREQ_LABEL[task.frequency] || task.frequency}
                      </span>
                      {task.priority !== "normal" && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-700 ring-1 ring-amber-200">
                          {task.priority}
                        </span>
                      )}
                      {task.branch?.name && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {task.branch.name}
                        </span>
                      )}
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ring-1 ${STATUS_BADGE[task.status] || STATUS_BADGE.pending}`}>
                      {STATUS_TEXT[task.status] || task.status}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">{task.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {task.category} · Due <b>{task.dueDate}</b>
                      {task.isOverdue && <span className="ml-1.5 font-extrabold text-rose-600">(OVERDUE)</span>}
                    </p>
                    {task.description && <p className="mt-2 text-xs text-slate-600">{task.description}</p>}
                  </div>

                  {task.checklist?.length > 0 && (
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Checklist ({task.checklist.filter((c) => c.checked).length}/{task.checklist.length})
                      </p>
                      {task.checklist.map((step) => (
                        <div key={step.id} className="flex items-center gap-2 text-xs text-slate-700">
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded text-[10px] font-bold ${
                              step.checked ? "bg-emerald-500 text-white" : "border border-slate-300 bg-white text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                          <span>{step.label}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {task.status === "rework" && task.reviewNote && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      <b>Admin Rework Note:</b> {task.reviewNote}
                    </div>
                  )}

                  {task.status === "verified" && task.reviewNote && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
                      <b>Verified Note:</b> {task.reviewNote}
                    </div>
                  )}

                  {task.proofUrl && (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                      <img src={proofFullUrl(task.proofUrl)} alt="Submitted live proof" className="h-36 w-full object-cover" />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <Icon name="camera" className="h-3.5 w-3.5 text-indigo-500" />
                    {PROOF_LABEL[task.proofMode] || task.proofMode}
                  </span>

                  {canSubmit ? (
                    <button
                      type="button"
                      onClick={() => setActiveTask(task)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition ${
                        task.status === "rework"
                          ? "bg-rose-600 hover:bg-rose-700"
                          : "bg-indigo-600 hover:bg-indigo-700"
                      }`}
                    >
                      <Icon name="check" className="h-4 w-4" />
                      {task.status === "rework" ? "Fix & Re-Submit" : "Complete & Submit"}
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-slate-400">
                      {task.status === "submitted" ? "Waiting for Admin review" : `Verified by ${task.reviewedByName || "Admin"}`}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Submit Task Modal (with Live Camera Only Proof) */}
      <Modal
        open={Boolean(activeTask)}
        onClose={() => setActiveTask(null)}
        maxWidth="max-w-2xl"
        label={activeTask ? `Submit Task · ${activeTask.title}` : "Submit Task"}
      >
        {activeTask && (
          <SubmitTaskModalBody
            task={activeTask}
            onClose={() => setActiveTask(null)}
            onSubmitted={async () => {
              setActiveTask(null);
              reload();
              await refreshTasks();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function SubmitTaskModalBody({ task, onClose, onSubmitted }) {
  const [checklist, setChecklist] = useState(() =>
    (task.checklist || []).map((c) => ({ id: c.id, label: c.label, checked: Boolean(c.checked) })),
  );
  const [note, setNote] = useState("");
  const [showCamera, setShowCamera] = useState(task.proofMode === "mandatory_camera");
  const [photo, setPhoto] = useState("");
  const [location, setLocation] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const toggleStep = (id) => {
    setChecklist((prev) => prev.map((s) => (s.id === id ? { ...s, checked: !s.checked } : s)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (task.proofMode === "mandatory_camera" && !photo) {
      setShowCamera(true);
      return setError("Please capture a live camera photo proof before submitting.");
    }
    setSubmitting(true);
    try {
      await tasksApi.submit(task.id, {
        checklist: checklist.map((c) => ({ id: c.id, checked: c.checked })),
        note: note.trim(),
        photoDataUrl: photo,
        location,
      });
      await onSubmitted();
    } catch (err) {
      setError(errorMessage(err, "Could not submit task."));
      setSubmitting(false);
    }
  };

  return (
    <div className="max-h-[90vh] overflow-y-auto rounded-[28px] bg-white shadow-2xl">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">{task.title}</h3>
          <p className="text-xs text-slate-500">
            {FREQ_LABEL[task.frequency]} · Due {task.dueDate} · {PROOF_LABEL[task.proofMode]}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
        {error && (
          <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
            {error}
          </p>
        )}

        {task.status === "rework" && task.reviewNote && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            <b>Admin Feedback to Fix:</b> {task.reviewNote}
          </div>
        )}

        {checklist.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
            <p className="text-xs font-extrabold text-slate-700">Tick Completed Steps</p>
            {checklist.map((step) => (
              <label key={step.id} className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-xs font-medium text-slate-800 border border-slate-200">
                <input
                  type="checkbox"
                  checked={step.checked}
                  onChange={() => toggleStep(step.id)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>{step.label}</span>
              </label>
            ))}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Completion Remarks / Notes
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write a brief note on what was completed..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-400"
          />
        </div>

        {task.proofMode !== "none" && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/30 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-indigo-950">
                  Live Camera Proof {task.proofMode === "mandatory_camera" ? "(Required *)" : "(Optional)"}
                </p>
                <p className="text-[11px] text-slate-500">Gallery upload is disabled — capture live photo using camera.</p>
              </div>
              {task.proofMode === "optional_camera" && (
                <button
                  type="button"
                  onClick={() => {
                    if (showCamera) {
                      setShowCamera(false);
                      setPhoto("");
                    } else {
                      setShowCamera(true);
                    }
                  }}
                  className="cursor-pointer rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                >
                  {showCamera ? "Remove Camera" : "Open Live Camera"}
                </button>
              )}
            </div>

            {showCamera && (
              <CameraSelfiePanel
                mode="proof"
                defaultFacing="environment"
                allowUpload={false}
                captureOnly
                photoState={photo}
                onPhotoChange={setPhoto}
                onLocationChange={setLocation}
              />
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-indigo-500/25 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60"
          >
            <Icon name="check" className="h-4 w-4" />
            {submitting ? "Submitting…" : "Submit for Admin Check"}
          </button>
        </div>
      </form>
    </div>
  );
}
