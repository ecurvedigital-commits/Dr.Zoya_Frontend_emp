import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Icon from "../Icon";
import { Avatar } from "../Brand";
import PunchOutModal from "../PunchOutModal";
import { useApp } from "../../context/appContext";
import useNow from "../../hooks/useNow";
import { formatClock, workedMs } from "../../utils/attendance";

const TITLES = {
  "/dashboard": ["Dashboard", "Overview"],
  "/hrms": ["HRMS", "Attendance calendar"],
  "/tasks": ["My Tasks", "Daily & Monthly"],
  "/expenses": ["My Expenses", "Claims & Reimbursements"],
  "/leaves": ["Leave Requests", "Apply & Track"],
  "/payslips": ["My Payslips", "Salary & Payouts"],
  "/inventory": ["Clinic Inventory", "Stock & batches"],
  "/sell": ["Sell Products", "Point of sale"],
  "/appointments": ["Appointments", "Front desk"],
  "/consultations": ["Consultations", "OPD & fees"],
  "/patients": ["Patients", "Directory & billing"],
};

export default function Topbar({ onMenu }) {
  const { user, branches = [], activeBranch, activeBranchId, selectBranch, todayRecord, taskSummary, punchOut } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const now = useNow();
  const [outOpen, setOutOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef(null);
  const [title, crumb] = TITLES[pathname] || ["Employee Portal", ""];
  const onDuty = todayRecord?.in && !todayRecord?.out;

  const counts = taskSummary?.counts || { actionNeeded: 0, rework: 0, pendingToday: 0, pendingMonthly: 0 };
  const urgentItems = taskSummary?.urgentItems || [];

  useEffect(() => {
    const onDocClick = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/75 backdrop-blur-xl">
      <div className="flex h-[72px] items-center gap-4 px-4 sm:px-8">
        <button
          type="button"
          onClick={onMenu}
          className="grid h-10 w-10 cursor-pointer place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 lg:hidden"
          aria-label="Open menu"
        >
          <Icon name="menu" className="h-5 w-5" />
        </button>

        <div key={pathname} className="animate-fade-in min-w-0">
          <p className="text-[11px] font-semibold text-slate-400">
            Employee Portal <span className="mx-1 text-slate-300">/</span> {crumb}
          </p>
          <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900">{title}</h1>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {branches.length > 1 ? (
            <div className="flex items-center gap-1.5 rounded-2xl border border-teal-200 bg-teal-50/80 px-2.5 py-1 text-xs font-extrabold text-teal-800">
              <span className="h-2 w-2 shrink-0 rounded-full bg-teal-500" />
              <select
                value={activeBranchId}
                onChange={(e) => selectBranch(e.target.value)}
                title="Switch active clinic branch"
                className="max-w-[155px] cursor-pointer bg-transparent py-0.5 text-xs font-extrabold text-teal-900 outline-none sm:max-w-[200px]"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            activeBranch?.name && (
              <div
                className="hidden items-center gap-1.5 rounded-2xl border border-teal-200 bg-teal-50/80 px-3 py-1.5 text-xs font-extrabold text-teal-800 md:flex"
                title={`Assigned Clinic Branch: ${activeBranch.name}`}
              >
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                <span className="max-w-[180px] truncate">{activeBranch.name}</span>
              </div>
            )
          )}

          <div className="hidden items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 md:flex">
            <Icon name="clock" className="h-4 w-4 text-indigo-500" />
            <span className="text-sm font-bold tabular-nums text-slate-800">
              {now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true })}
            </span>
          </div>

          {/* Task Notification Bell */}
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              className={`relative grid h-10 w-10 cursor-pointer place-items-center rounded-xl border transition ${
                counts.rework > 0
                  ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                  : counts.actionNeeded > 0
                    ? "border-indigo-200 bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
              }`}
              aria-label="Task Notifications"
              title="Task Notifications"
            >
              <Icon name="bell" className="h-5 w-5" />
              {counts.actionNeeded > 0 && (
                <span
                  className={`absolute -right-1 -top-1 grid min-w-[18px] h-[18px] place-items-center rounded-full px-1 text-[10px] font-extrabold text-white ring-2 ring-white ${
                    counts.rework > 0 ? "bg-rose-600 animate-pulse" : "bg-indigo-600"
                  }`}
                >
                  {counts.actionNeeded > 9 ? "9+" : counts.actionNeeded}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/15 z-40">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">Task Notifications</p>
                    <p className="text-[11px] text-slate-500">
                      {counts.rework > 0
                        ? `${counts.rework} rework alert · ${counts.pendingToday + counts.pendingMonthly} pending`
                        : counts.actionNeeded > 0
                          ? `${counts.pendingToday} today · ${counts.pendingMonthly} monthly pending`
                          : "All assigned tasks are up to date"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBellOpen(false);
                      navigate("/tasks");
                    }}
                    className="cursor-pointer text-xs font-bold text-indigo-600 hover:underline"
                  >
                    View All
                  </button>
                </div>

                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {urgentItems.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-400">
                      No pending tasks or rework alerts right now.
                    </div>
                  ) : (
                    urgentItems.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setBellOpen(false);
                          navigate("/tasks");
                        }}
                        className="flex w-full cursor-pointer items-start gap-2.5 px-4 py-3 text-left transition hover:bg-slate-50"
                      >
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                            t.status === "rework"
                              ? "bg-rose-500"
                              : t.frequency === "monthly"
                                ? "bg-violet-500"
                                : "bg-amber-500"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-bold text-slate-800">{t.title}</p>
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                t.status === "rework"
                                  ? "bg-rose-100 text-rose-700"
                                  : t.frequency === "monthly"
                                    ? "bg-violet-100 text-violet-700"
                                    : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {t.status === "rework" ? "Rework" : t.frequency}
                            </span>
                          </div>
                          {t.status === "rework" && t.reviewNote ? (
                            <p className="mt-0.5 line-clamp-2 text-[11px] font-medium text-rose-600">{t.reviewNote}</p>
                          ) : (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Due {t.dueDate} {t.proofMode === "mandatory_camera" ? "· Live Camera" : ""}
                            </p>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div
            className={`hidden items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold sm:flex ${
              onDuty ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-600"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {onDuty && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400" />}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${onDuty ? "bg-emerald-500" : "bg-slate-400"}`} />
            </span>
            {onDuty ? `On duty · ${formatClock(workedMs(todayRecord, now.getTime()))}` : "Shift complete"}
          </div>

          {onDuty && (
            <button
              type="button"
              onClick={() => setOutOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-lg shadow-rose-500/25 transition hover:shadow-rose-500/45 active:scale-95 sm:px-4"
            >
              <Icon name="punchOut" className="h-4 w-4" />
              <span className="hidden sm:inline">Punch Out</span>
            </button>
          )}

          <div className="ml-1 flex items-center gap-2.5 border-l border-slate-200 pl-3 sm:pl-4">
            <Avatar user={user} photo={todayRecord?.selfie} size={38} />
            <div className="hidden leading-tight xl:block">
              <p className="text-sm font-bold text-slate-900">{user.name}</p>
              <p className="text-[11px] text-slate-400">
                {[activeBranch?.code || activeBranch?.name, user.designation || "Employee"].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
        </div>
      </div>

      <PunchOutModal
        open={outOpen}
        onClose={() => setOutOpen(false)}
        onConfirm={async () => {
          await punchOut();
          setOutOpen(false);
        }}
        record={todayRecord}
      />
    </header>
  );
}
