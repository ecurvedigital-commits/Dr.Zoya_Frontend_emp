import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { Avatar } from "../components/Brand";
import StatCard from "../components/StatCard";
import ProgressRing from "../components/ProgressRing";
import PunchOutModal from "../components/PunchOutModal";
import { ErrorState, Spinner } from "../components/Loader";
import { useApp } from "../context/appContext";
import useNow from "../hooks/useNow";
import { dashboardApi } from "../api/services";
import { errorMessage } from "../api/axios";
import {
  MONTHS,
  formatClock,
  formatDuration,
  formatMinutes,
  formatMoney,
  formatShift,
  formatTime,
  greeting,
  parseKey,
  statusMeta,
  toRecord,
  workedMs,
} from "../utils/attendance";

export default function Dashboard() {
  const { user, todayRecord, taskSummary, shift, version, punchOut } = useApp();
  const now = useNow();
  const [outOpen, setOutOpen] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  // GET /dashboard — refetched after every punch (version) or on retry
  useEffect(() => {
    let cancelled = false;
    dashboardApi
      .get()
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "Could not load your dashboard.")));
    return () => {
      cancelled = true;
    };
  }, [version, reload]);

  const retry = useCallback(() => {
    setError("");
    setReload((r) => r + 1);
  }, []);

  const month = data?.month?.summary;
  const salary = data?.salary;

  const last7 = useMemo(
    () =>
      (data?.last7 || []).map((d) => ({
        date: parseKey(d.date),
        status: d.status,
        ms: (d.workedMinutes || 0) * 60000,
      })),
    [data],
  );
  const recent = useMemo(() => (data?.recent || []).map(toRecord).filter((r) => r?.in).slice(0, 5), [data]);

  const onDuty = todayRecord?.in && !todayRecord?.out;
  const worked = workedMs(todayRecord, now.getTime());
  const shiftMs = shift.fullDayMinutes * 60000;
  const shiftPct = Math.min(100, Math.round((worked / shiftMs) * 100));
  const late = todayRecord?.isLate;
  const maxMs = Math.max(shiftMs, ...last7.map((d) => d.ms));
  const firstName = user.name.split(" ")[0];
  const leftMs = Math.max(0, shiftMs - worked);

  return (
    <div className="space-y-6">
      {/* ---------- hero ---------- */}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <section className="animate-fade-up relative overflow-hidden rounded-[32px] bg-[#0b0a1f] p-6 text-white shadow-2xl shadow-indigo-900/20 sm:p-8">
          <div className="animate-blob absolute -right-20 -top-28 h-80 w-80 rounded-full bg-violet-600/50 blur-[90px]" />
          <div className="animate-blob absolute -bottom-32 left-10 h-72 w-72 rounded-full bg-indigo-600/40 blur-[90px] [animation-delay:-7s]" />
          <div className="bg-grid absolute inset-0 opacity-70" />

          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-indigo-100/80 backdrop-blur">
                <Icon name="calendar" className="h-3.5 w-3.5" />
                {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              </p>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
                {greeting(now)}, <span className="text-shine">{firstName}</span> 👋
              </h2>
              <p className="mt-2 max-w-md text-sm text-indigo-100/60">
                {onDuty
                  ? "You are on duty. Your working time is being tracked live."
                  : "Your shift is complete for today. See you tomorrow!"}
              </p>
            </div>

            {todayRecord?.selfie && (
              <div className="relative mx-auto shrink-0 lg:mx-0">
                <span className="animate-spin-slow absolute -inset-3 rounded-full border border-dashed border-fuchsia-300/40" />
                <img src={todayRecord.selfie} alt="Today's punch-in selfie" className="relative h-24 w-24 rounded-full object-cover ring-4 ring-white/15" />
                <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-emerald-500 ring-4 ring-[#0b0a1f]">
                  <Icon name="check" className="h-4 w-4" strokeWidth={3} />
                </span>
              </div>
            )}
          </div>

          <div className="relative mt-8 grid gap-3 sm:grid-cols-3">
            <div className="glass rounded-2xl p-4">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-100/60">Punch in</span>
                <div className="flex items-center gap-1">
                  {(todayRecord?.reLoginCount || 0) > 0 && (
                    <span className="rounded-full bg-sky-400/20 px-2 py-0.5 text-[9px] font-bold text-sky-200">
                      SESSION #{(todayRecord.sessions || []).length}
                    </span>
                  )}
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${late ? "bg-amber-400/20 text-amber-300" : "bg-emerald-400/20 text-emerald-300"}`}>
                    {late ? "LATE" : "ON TIME"}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">{formatTime(todayRecord?.lastIn || todayRecord?.in)}</p>
              <p className="truncate text-[11px] text-indigo-100/60" title={todayRecord?.inLocation?.address || ""}>
                {todayRecord?.inLocation?.address ? `📍 ${todayRecord.inLocation.address}` : "Selfie verified"}
              </p>
            </div>
            <div className="glass rounded-2xl p-4">
              <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-100/60">Punch out</span>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">{todayRecord?.out ? formatTime(todayRecord.out) : "--:--"}</p>
              <p className="truncate text-[11px] text-indigo-100/60" title={todayRecord?.outLocation?.address || ""}>
                {todayRecord?.out
                  ? todayRecord?.outLocation?.address
                    ? `📍 ${todayRecord.outLocation.address}`
                    : "Shift & selfie verified"
                  : leftMs
                    ? `${formatDuration(leftMs)} left for full day`
                    : "Full day completed"}
              </p>
            </div>
            <div className="glass rounded-2xl p-4">
              <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-100/60">Working hours</span>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">{formatClock(worked)}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-1000" style={{ width: `${shiftPct}%` }} />
              </div>
            </div>
          </div>

          <div className="relative mt-6 flex flex-wrap items-center gap-3">
            {onDuty ? (
              <button
                type="button"
                onClick={() => setOutOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 px-5 py-3 text-sm font-bold shadow-lg shadow-rose-500/30 transition hover:shadow-rose-500/50 active:scale-95"
              >
                <Icon name="punchOut" className="h-4 w-4" /> Punch Out
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500/15 px-5 py-3 text-sm font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                <Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> Shift complete · {formatDuration(worked)}
              </span>
            )}
            <Link
              to="/hrms"
              className="group inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-bold backdrop-blur transition hover:bg-white/15"
            >
              <Icon name="calendarCheck" className="h-4 w-4" /> View HRMS
              <Icon name="arrowRight" className="h-4 w-4 transition group-hover:translate-x-1" />
            </Link>
          </div>
        </section>

        {/* profile */}
        <section className="animate-fade-up card relative overflow-hidden p-6 [animation-delay:0.08s]">
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500">
            <div className="bg-grid absolute inset-0" />
          </div>
          <div className="relative mt-8 flex flex-col items-center text-center">
            <div className="rounded-full bg-white p-1.5 shadow-xl">
              <Avatar user={user} photo={todayRecord?.selfie} size={84} ring={false} />
            </div>
            <h3 className="mt-3 text-lg font-extrabold text-slate-900">{user.name}</h3>
            <p className="text-xs font-semibold text-indigo-600">
              {user.designation || "Employee"}
            </p>
          </div>
          <dl className="relative mt-6 space-y-3 text-sm">
            {[
              ["badge", "Employee ID", user.employeeId],
              ["mail", user.email ? "Email" : "Phone", user.email || user.phone || "—"],
              ["clock", "Shift", `${formatShift(shift.shiftStart)} – ${formatShift(shift.shiftEnd)}`],
              ["wallet", "Monthly salary", formatMoney(salary?.monthlySalary)],
            ].map(([icon, k, v]) => (
              <div key={k} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-indigo-500 shadow-sm">
                  <Icon name={icon} className="h-4 w-4" />
                </span>
                <div className="min-w-0 text-left">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</dt>
                  <dd className="truncate font-semibold text-slate-800">{v}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* ---------- my tasks strip ---------- */}
      <section className="animate-fade-up card p-5 sm:p-6 [animation-delay:0.06s]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-extrabold tracking-tight text-slate-900">My Daily &amp; Monthly Tasks</h3>
              {(taskSummary?.counts?.rework || 0) > 0 && (
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                  {taskSummary.counts.rework} Rework Needed
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Pending Today: <b>{taskSummary?.counts?.pendingToday ?? 0}</b> · Monthly Pending:{" "}
              <b>{taskSummary?.counts?.pendingMonthly ?? 0}</b> · Awaiting Admin Check:{" "}
              <b>{taskSummary?.counts?.submitted ?? 0}</b> · Verified:{" "}
              <b className="text-emerald-600">{taskSummary?.counts?.verified ?? 0}</b>
            </p>
          </div>
          <Link
            to="/tasks"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Icon name="fileText" className="h-4 w-4" />
            Open My Tasks ({taskSummary?.counts?.actionNeeded ?? 0} due)
          </Link>
        </div>

        {(taskSummary?.urgentItems || []).length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {taskSummary.urgentItems.slice(0, 6).map((t) => (
              <Link
                key={t.id}
                to="/tasks"
                className={`group rounded-2xl border p-3.5 transition hover:shadow-md ${
                  t.status === "rework"
                    ? "border-rose-200 bg-rose-50/50 hover:border-rose-300"
                    : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      t.status === "rework"
                        ? "bg-rose-100 text-rose-700"
                        : t.frequency === "monthly"
                          ? "bg-violet-100 text-violet-700"
                          : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {t.status === "rework" ? "Rework" : t.frequency}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">{t.dueDate}</span>
                </div>
                <p className="mt-2 truncate text-sm font-bold text-slate-900 group-hover:text-indigo-700">{t.title}</p>
                <p className="mt-1 truncate text-[11px] text-slate-500">
                  {t.status === "rework" && t.reviewNote
                    ? `Admin Note: ${t.reviewNote}`
                    : t.proofMode === "mandatory_camera"
                      ? "Live camera proof required"
                      : t.category}
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
            All due daily and monthly tasks are submitted or verified!
          </p>
        )}
      </section>

      {/* ---------- month stats ---------- */}
      <div className="flex items-end justify-between">
        <div>
          <h3 className="text-lg font-extrabold tracking-tight text-slate-900">{MONTHS[now.getMonth()]} overview</h3>
          <p className="text-xs text-slate-400">Attendance summary for this month</p>
        </div>
        <Link to="/hrms" className="text-xs font-bold text-indigo-600 hover:text-indigo-700">
          Full calendar →
        </Link>
      </div>
      {error ? (
        <section className="card">
          <ErrorState message={error} onRetry={retry} />
        </section>
      ) : !data ? (
        <section className="card">
          <Spinner label="Loading your attendance…" />
        </section>
      ) : (
        <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Present days"
          value={month.present}
          icon="calendarCheck"
          tone="emerald"
          ratio={month.attendancePercent / 100}
          hint={`${month.fullDay} full · ${month.shortLeave} SL · ${month.halfDay} HD`}
          delay={0.1}
        />
        <StatCard
          label="Absent days"
          value={month.absent + month.missedPunch}
          icon="x"
          tone="rose"
          ratio={(month.absent + month.missedPunch) / Math.max(1, month.present + month.absent + month.missedPunch)}
          hint={month.missedPunch ? `Incl. ${month.missedPunch} missed punch` : "Working days missed"}
          delay={0.16}
        />
        <StatCard
          label="Total hours"
          value={Math.floor(month.totalWorkedMinutes / 60)}
          suffix="h"
          icon="timer"
          tone="indigo"
          hint={`Avg ${formatMinutes(month.avgWorkedMinutes)} / day`}
          delay={0.22}
        />
        <StatCard
          label="Earned so far"
          value={Math.round(salary?.netPayable ?? salary?.earnedTillToday ?? 0)}
          prefix="₹"
          icon="wallet"
          tone="amber"
          ratio={salary?.monthlySalary ? (salary?.earnedTillToday || 0) / salary.monthlySalary : 0}
          hint={`${salary?.paidDaysTillToday ?? 0} paid days · of ${formatMoney(salary?.monthlySalary)}${salary?.reimbursements > 0 ? ` + ${formatMoney(salary.reimbursements)} exp` : ""}`}
          delay={0.28}
        />
      </div>

      {/* ---------- bottom row ---------- */}
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] xl:grid-cols-[1.3fr_1fr_1fr]">
        {/* weekly chart */}
        <section className="animate-fade-up card p-6 [animation-delay:0.3s]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-slate-900">Last 7 days</h3>
              <p className="text-xs text-slate-400">Working hours per day</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-600">
              <Icon name="trending" className="h-3.5 w-3.5" />
              {formatDuration(last7.reduce((s, d) => s + d.ms, 0))}
            </span>
          </div>
          <div className="mt-6 flex h-48 items-end gap-3">
            {last7.map((d, i) => {
              const pct = d.ms ? Math.max(8, (d.ms / maxMs) * 100) : 6;
              const isToday = i === 6;
              return (
                <div key={i} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-[10px] font-bold tabular-nums text-slate-500 opacity-0 transition group-hover:opacity-100">
                    {d.ms ? formatDuration(d.ms) : statusMeta(d.status).label}
                  </span>
                  <div
                    className={`animate-bar w-full max-w-10 origin-bottom rounded-xl bg-gradient-to-t ${statusMeta(d.status).bar} ${isToday ? "ring-2 ring-indigo-400 ring-offset-2" : ""} transition group-hover:brightness-110`}
                    style={{ height: `${pct}%`, animationDelay: `${0.35 + i * 0.07}s` }}
                  />
                  <span className={`text-[11px] font-bold ${isToday ? "text-indigo-600" : "text-slate-400"}`}>
                    {d.date.toLocaleDateString("en-IN", { weekday: "short" })}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* attendance ring + timeline */}
        <section className="animate-fade-up card p-6 [animation-delay:0.36s]">
          <h3 className="font-extrabold text-slate-900">Today&apos;s timeline</h3>
          <p className="text-xs text-slate-400">Today&apos;s activity</p>
          <ol className="relative mt-6 space-y-5 border-l-2 border-dashed border-slate-200 pl-6">
            {[
              { label: "Shift start", time: formatShift(shift.shiftStart), done: true, tone: "bg-slate-300" },
              { label: "Punched in (selfie)", time: formatTime(todayRecord?.in), done: true, tone: late ? "bg-amber-500" : "bg-emerald-500" },
              {
                label: todayRecord?.out ? "Punched out" : "Working now",
                time: todayRecord?.out ? formatTime(todayRecord.out) : formatClock(worked),
                done: Boolean(todayRecord?.out),
                tone: todayRecord?.out ? "bg-rose-500" : "bg-indigo-500",
                live: !todayRecord?.out,
              },
              { label: "Shift end", time: formatShift(shift.shiftEnd), done: false, tone: "bg-slate-200" },
            ].map((s, i) => (
              <li key={s.label} className="animate-slide-left relative" style={{ animationDelay: `${0.4 + i * 0.08}s` }}>
                <span className={`absolute -left-[33px] top-0.5 grid h-4 w-4 place-items-center rounded-full ring-4 ring-white ${s.tone}`}>
                  {s.live && <span className={`absolute inset-0 animate-ping rounded-full ${s.tone}`} />}
                </span>
                <div className="flex items-center justify-between gap-3">
                  <p className={`text-sm font-semibold ${s.done || s.live ? "text-slate-800" : "text-slate-400"}`}>{s.label}</p>
                  <p className="text-sm font-bold tabular-nums text-slate-900">{s.time}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="animate-fade-up card flex flex-col p-6 [animation-delay:0.42s] lg:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-slate-900">Recent logs</h3>
              <p className="text-xs text-slate-400">Last 5 punch records</p>
            </div>
            <ProgressRing value={month.attendancePercent} size={72} stroke={11} label="Month" />
          </div>
          <ul className="mt-4 flex-1 divide-y divide-slate-100">
            {recent.map((r, i) => {
              const st = statusMeta(r.status);
              const d = new Date(r.in);
              return (
                <li key={r.id || r.date} className="animate-fade-up flex items-center gap-3 py-3" style={{ animationDelay: `${0.45 + i * 0.06}s` }}>
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-50 text-center ring-1 ring-slate-100">
                    <div className="leading-none">
                      <p className="text-sm font-extrabold text-slate-900">{d.getDate()}</p>
                      <p className="text-[9px] font-bold uppercase text-slate-400">{MONTHS[d.getMonth()].slice(0, 3)}</p>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold tabular-nums text-slate-800">
                      {formatTime(r.in)} → {r.out ? formatTime(r.out) : "now"}
                    </p>
                    <p className="text-[11px] text-slate-400">{formatDuration(workedMs(r, now.getTime()))}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${st.chip}`}>
                    {r.isLate && r.status !== "on_duty" ? `${st.label} · Late` : st.label}
                  </span>
                </li>
              );
            })}
          </ul>
          {!recent.length && <p className="py-8 text-center text-xs text-slate-400">No punch records yet.</p>}
        </section>
      </div>
        </>
      )}

      <PunchOutModal
        open={outOpen}
        onClose={() => setOutOpen(false)}
        onConfirm={async (photo, location) => {
          await punchOut(photo, location);
          setOutOpen(false);
        }}
        record={todayRecord}
      />
    </div>
  );
}
