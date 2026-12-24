import { useCallback, useEffect, useMemo, useState } from "react";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import StatCard from "../components/StatCard";
import ProgressRing from "../components/ProgressRing";
import { ErrorState, Spinner } from "../components/Loader";
import { useApp } from "../context/appContext";
import { attendanceApi, salaryApi } from "../api/services";
import { errorMessage } from "../api/axios";
import {
  LEGEND,
  MONTHS,
  WEEKDAYS,
  dateKey,
  formatDuration,
  formatMinutes,
  formatMoney,
  formatShift,
  formatTime,
  statusMeta,
  toDay,
  workedMs,
} from "../utils/attendance";

const NO_RECORD = {
  absent: ["x", "bg-rose-50 text-rose-500", "No punch-in record for this day"],
  paid_leave: ["plane", "bg-indigo-50 text-indigo-600", "Approved Paid Leave (No salary deduction)"],
  unpaid_leave: ["plane", "bg-slate-100 text-slate-500", "Approved Unpaid Leave"],
  missed_punch: ["alert", "bg-rose-50 text-rose-500", "Punched in but never punched out"],
  weekly_off: ["coffee", "bg-slate-100 text-slate-400", "Weekly off — enjoy your day!"],
  upcoming: ["calendar", "bg-slate-100 text-slate-400", "This day is still upcoming"],
  pending: ["calendar", "bg-indigo-50 text-indigo-500", "You have not punched in yet today"],
  not_joined: ["calendar", "bg-slate-100 text-slate-400", "Before your joining date"],
  inactive: ["lock", "bg-slate-100 text-slate-400", "Account was inactive on this day"],
};

/** Worked time: the stored value once punched out, live while on duty. */
const recWorked = (rec) => (rec?.out && rec.workedMinutes != null ? rec.workedMinutes * 60000 : workedMs(rec));

function DayDetail({ day, onClose, shift }) {
  if (!day) return null;
  const { date, rec, status } = day;
  const meta = statusMeta(status);
  const empty = NO_RECORD[status] || NO_RECORD.upcoming;
  return (
    <div className="overflow-hidden rounded-[28px] bg-white shadow-2xl">
      <div className="relative overflow-hidden bg-[#0b0a1f] px-6 pb-6 pt-6 text-white">
        <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-violet-600/50 blur-3xl" />
        <div className="bg-grid absolute inset-0 opacity-60" />
        <div className="relative flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/10 text-center ring-1 ring-white/15 backdrop-blur">
              <div className="leading-none">
                <p className="text-2xl font-extrabold">{date.getDate()}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-200">{MONTHS[date.getMonth()].slice(0, 3)}</p>
              </div>
            </div>
            <div>
              <p className="text-lg font-extrabold">{date.toLocaleDateString("en-IN", { weekday: "long" })}</p>
              <p className="text-xs text-indigo-100/60">
                {date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
              </p>
              <span className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${meta.chip}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} /> {meta.label}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-indigo-100/70 transition hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="p-6">
        {rec ? (
          <>
            <div className="grid grid-cols-3 gap-3">
              {[
                ["punchIn", "Punch in", formatTime(rec.in), "text-emerald-600 bg-emerald-50"],
                ["punchOut", "Punch out", rec.out ? formatTime(rec.out) : "On duty", "text-rose-600 bg-rose-50"],
                ["timer", "Worked", formatDuration(recWorked(rec)), "text-indigo-600 bg-indigo-50"],
              ].map(([icon, k, v, tone], i) => (
                <div key={k} className="animate-fade-up rounded-2xl border border-slate-100 p-3.5 text-center" style={{ animationDelay: `${0.05 + i * 0.06}s` }}>
                  <span className={`mx-auto grid h-9 w-9 place-items-center rounded-xl ${tone}`}>
                    <Icon name={icon} className="h-[18px] w-[18px]" />
                  </span>
                  <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</p>
                  <p className="mt-0.5 text-sm font-extrabold tabular-nums text-slate-900">{v}</p>
                </div>
              ))}
            </div>

            <div className="animate-fade-up mt-5 flex items-center gap-4 rounded-2xl bg-slate-50 p-4 [animation-delay:0.25s]">
              {rec.selfie ? (
                <img src={rec.selfie} alt="Punch-in selfie" className="h-20 w-20 rounded-2xl object-cover ring-2 ring-white shadow-md" />
              ) : (
                <span className="grid h-20 w-20 place-items-center rounded-2xl bg-white text-slate-300 ring-1 ring-slate-200">
                  <Icon name="camera" className="h-7 w-7" />
                </span>
              )}
              <div className="text-sm">
                <p className="font-bold text-slate-800">{rec.selfie ? "Selfie verified" : "No selfie on file"}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {rec.isLate ? `Late arrival — punched in after ${formatShift(shift.lateAfter)}.` : "On-time punch-in."}
                  {rec.edited && " Corrected by the admin."}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="py-6 text-center">
            <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${empty[1]}`}>
              <Icon name={empty[0]} className="h-7 w-7" />
            </span>
            <p className="mt-4 font-bold text-slate-800">{empty[2]}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Hrms() {
  const { user, shift, version } = useApp();
  const today = new Date();
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() }); // m is 0-11
  const [view, setView] = useState("calendar");
  const [dir, setDir] = useState(0);
  const [selected, setSelected] = useState(null);
  const [state, setState] = useState({ key: "", month: null, salary: null, error: "" });
  const [history, setHistory] = useState([]);
  const [reload, setReload] = useState(0);

  const monthKey = `${cursor.y}-${cursor.m}`;

  // GET /attendance/month + GET /salary/month for the selected month
  useEffect(() => {
    let cancelled = false;
    const key = monthKey;
    Promise.all([attendanceApi.month(cursor.y, cursor.m + 1), salaryApi.month(cursor.y, cursor.m + 1)])
      .then(([month, salary]) => !cancelled && setState({ key, month, salary, error: "" }))
      .catch((err) => !cancelled && setState({ key, month: null, salary: null, error: errorMessage(err, "Could not load attendance.") }));
    return () => {
      cancelled = true;
    };
  }, [cursor.y, cursor.m, monthKey, version, reload]);

  // GET /salary/history (last 6 months)
  useEffect(() => {
    let cancelled = false;
    salaryApi
      .history(6)
      .then((d) => !cancelled && setHistory(d.items || []))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [version]);

  const retry = useCallback(() => setReload((r) => r + 1), []);

  const loading = state.key !== monthKey && !state.error;
  const days = useMemo(() => (state.month?.days || []).map(toDay), [state.month]);
  const summary = state.month?.summary;
  const salary = state.salary;

  const isCurrent = cursor.y === today.getFullYear() && cursor.m === today.getMonth();
  const isFuture = cursor.y > today.getFullYear() || (cursor.y === today.getFullYear() && cursor.m >= today.getMonth());

  function moveMonth(delta) {
    setDir(delta);
    setCursor(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  const firstYear = Math.min(today.getFullYear() - 1, Number(user.joiningDate?.slice(0, 4)) || today.getFullYear());
  const years = [];
  for (let y = firstYear; y <= today.getFullYear(); y++) years.push(y);

  // Monday-first offset
  const lead = (new Date(cursor.y, cursor.m, 1).getDay() + 6) % 7;
  const todayKey = dateKey(today);
  const anim = dir > 0 ? "animate-slide-right" : dir < 0 ? "animate-slide-left" : "animate-fade-up";
  const weekendCol = (w) => shift.weeklyOff?.includes((WEEKDAYS.indexOf(w) + 1) % 7);

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="animate-fade-up flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-600 ring-1 ring-indigo-100">
            <Icon name="calendarCheck" className="h-3.5 w-3.5" /> HRMS · Attendance
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">My Attendance</h2>
          <p className="mt-1 text-sm text-slate-500">Every day&apos;s punch-in / punch-out and your salary, month by month.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
            <button type="button" onClick={() => moveMonth(-1)} className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900" aria-label="Previous month">
              <Icon name="chevronLeft" className="h-4 w-4" />
            </button>
            <select
              value={cursor.m}
              onChange={(e) => {
                const m = Number(e.target.value);
                setDir(m > cursor.m ? 1 : -1);
                setCursor((c) => ({ ...c, m }));
              }}
              className="cursor-pointer appearance-none rounded-lg bg-transparent px-2 py-1.5 text-sm font-bold text-slate-800 focus:outline-none"
              aria-label="Month"
            >
              {MONTHS.map((name, i) => (
                <option key={name} value={i}>{name}</option>
              ))}
            </select>
            <select
              value={cursor.y}
              onChange={(e) => {
                const y = Number(e.target.value);
                setDir(y > cursor.y ? 1 : -1);
                setCursor((c) => ({ ...c, y }));
              }}
              className="cursor-pointer appearance-none rounded-lg bg-transparent px-2 py-1.5 text-sm font-bold text-slate-800 focus:outline-none"
              aria-label="Year"
            >
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => moveMonth(1)}
              disabled={isFuture}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Next month"
            >
              <Icon name="chevronRight" className="h-4 w-4" />
            </button>
          </div>

          {!isCurrent && (
            <button
              type="button"
              onClick={() => {
                setDir(1);
                setCursor({ y: today.getFullYear(), m: today.getMonth() });
              }}
              className="animate-scale-in h-11 cursor-pointer rounded-2xl bg-indigo-600 px-4 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:bg-indigo-700"
            >
              Today
            </button>
          )}

          <div className="relative flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
            <span
              className={`absolute inset-y-1 w-[calc(50%-4px)] rounded-xl bg-[#0b0a1f] transition-all duration-300 ${view === "calendar" ? "left-1" : "left-1/2"}`}
            />
            {[
              ["calendar", "grid", "Calendar"],
              ["list", "list", "List"],
            ].map(([v, icon, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`relative z-10 inline-flex w-28 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${view === v ? "text-white" : "text-slate-500 hover:text-slate-800"}`}
              >
                <Icon name={icon} className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {state.error ? (
        <section className="card">
          <ErrorState message={state.error} onRetry={retry} />
        </section>
      ) : loading || !summary ? (
        <section className="card">
          <Spinner label={`Loading ${MONTHS[cursor.m]} ${cursor.y}…`} />
        </section>
      ) : (
        <>
      {/* summary */}
      <div key={`s-${monthKey}`} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
        <StatCard label="Present" value={summary.present} icon="calendarCheck" tone="emerald" hint={`${summary.fullDay} full days`} delay={0.05} />
        <StatCard label="SL / Half day" value={summary.shortLeave + summary.halfDay} icon="alert" tone="amber" hint={`${summary.shortLeave} SL · ${summary.halfDay} HD`} delay={0.1} />
        <StatCard label="Absent" value={summary.absent + summary.missedPunch} icon="x" tone="rose" hint={summary.missedPunch ? `Incl. ${summary.missedPunch} missed punch` : "Working days missed"} delay={0.15} />
        <StatCard label="Weekly off" value={summary.weeklyOff} icon="coffee" tone="slate" hint="Paid holidays" delay={0.2} />
        <StatCard label="Total hours" value={Math.floor(summary.totalWorkedMinutes / 60)} suffix="h" icon="timer" tone="indigo" hint={`Avg ${formatMinutes(summary.avgWorkedMinutes)}`} delay={0.25} />
        <div className="animate-fade-up card flex items-center justify-center gap-4 p-4 [animation-delay:0.3s] sm:col-span-2 lg:col-span-1">
          <ProgressRing value={summary.attendancePercent} size={104} stroke={10} />
        </div>
      </div>

      {salary && <SalaryCard key={`p-${monthKey}`} salary={salary} history={history} />}

      {/* calendar / list */}
      <section className="animate-fade-up card overflow-hidden [animation-delay:0.2s]">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <h3 key={monthKey} className="animate-fade-in text-lg font-extrabold text-slate-900">
            {MONTHS[cursor.m]} <span className="text-slate-400">{cursor.y}</span>
          </h3>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {LEGEND.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span className={`h-2.5 w-2.5 rounded-full ${statusMeta(s).dot}`} /> {statusMeta(s).label}
              </span>
            ))}
          </div>
        </div>

        {view === "calendar" ? (
          <div key={`c-${monthKey}`} className={`${anim} p-3 sm:p-5`}>
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
              {WEEKDAYS.map((w) => (
                <div key={w} className={`pb-1 text-center text-[11px] font-bold uppercase tracking-wider ${weekendCol(w) ? "text-rose-400" : "text-slate-400"}`}>
                  {w}
                </div>
              ))}
              {Array.from({ length: lead }).map((_, i) => (
                <div key={`e${i}`} />
              ))}
              {days.map((day, i) => {
                const meta = statusMeta(day.status);
                const isToday = day.key === todayKey;
                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => setSelected(day)}
                    className={`animate-scale-in group relative flex min-h-[64px] cursor-pointer flex-col rounded-xl p-1.5 text-left ring-1 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:min-h-[104px] sm:rounded-2xl sm:p-2.5 ${meta.cell} ${
                      isToday ? "ring-2 ring-indigo-500! shadow-lg shadow-indigo-500/20" : ""
                    }`}
                    style={{ animationDelay: `${i * 0.014}s` }}
                  >
                    <div className="flex items-start justify-between">
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-lg text-xs font-extrabold sm:h-7 sm:w-7 sm:text-sm ${
                          isToday ? "bg-indigo-600 text-white" : ["upcoming", "not_joined", "inactive"].includes(day.status) ? "text-slate-300" : "text-slate-800"
                        }`}
                      >
                        {day.date.getDate()}
                      </span>
                      <span className={`mt-1 h-2 w-2 rounded-full ${meta.dot} ${day.status === "pending" ? "animate-pulse" : ""}`} />
                    </div>

                    {day.rec ? (
                      <div className="mt-auto hidden space-y-0.5 text-[10.5px] font-semibold tabular-nums sm:block">
                        <p className="flex items-center gap-1 text-emerald-700">
                          <Icon name="punchIn" className="h-3 w-3" /> {formatTime(day.rec.in)}
                        </p>
                        <p className="flex items-center gap-1 text-rose-600">
                          <Icon name="punchOut" className="h-3 w-3" /> {day.rec.out ? formatTime(day.rec.out) : "On duty"}
                        </p>
                      </div>
                    ) : (
                      !["upcoming", "not_joined", "inactive"].includes(day.status) && (
                        <p className="mt-auto hidden text-[10.5px] font-bold sm:block">
                          <span className={`rounded-md px-1.5 py-0.5 ring-1 ${meta.chip}`}>{meta.short || meta.label}</span>
                        </p>
                      )
                    )}
                    {day.rec && (
                      <p className="mt-auto text-[9px] font-bold tabular-nums text-slate-500 sm:hidden">
                        {formatTime(day.rec.in).replace(/\s?[ap]m/i, "")}
                      </p>
                    )}
                    {day.rec?.selfie && (
                      <img src={day.rec.selfie} alt="" className="absolute bottom-2 right-2 hidden h-7 w-7 rounded-lg object-cover ring-2 ring-white transition group-hover:scale-125 sm:block" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div key={`l-${monthKey}`} className={`${anim} scrollbar-thin overflow-x-auto`}>
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Punch in</th>
                  <th className="px-4 py-3">Punch out</th>
                  <th className="px-4 py-3">Worked</th>
                  <th className="px-6 py-3 text-right">Selfie</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {days
                  .filter((d) => !["upcoming", "not_joined"].includes(d.status))
                  .reverse()
                  .map((day, i) => {
                    const meta = statusMeta(day.status);
                    return (
                      <tr
                        key={day.key}
                        onClick={() => setSelected(day)}
                        className="animate-fade-up cursor-pointer transition hover:bg-indigo-50/40"
                        style={{ animationDelay: `${i * 0.02}s` }}
                      >
                        <td className="px-6 py-3">
                          <p className="font-bold text-slate-800">
                            {day.date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                          </p>
                          <p className="text-[11px] text-slate-400">{day.date.toLocaleDateString("en-IN", { weekday: "long" })}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${meta.chip}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} /> {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-slate-700">{day.rec ? formatTime(day.rec.in) : "—"}</td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-slate-700">
                          {day.rec ? (day.rec.out ? formatTime(day.rec.out) : "On duty") : "—"}
                        </td>
                        <td className="px-4 py-3 font-bold tabular-nums text-slate-900">{day.rec ? formatDuration(recWorked(day.rec)) : "—"}</td>
                        <td className="px-6 py-3">
                          <div className="flex justify-end">
                            {day.rec?.selfie ? (
                              <img src={day.rec.selfie} alt="" className="h-9 w-9 rounded-xl object-cover ring-2 ring-white shadow" />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} maxWidth="max-w-md" label="Attendance detail">
        <DayDetail day={selected} shift={shift} onClose={() => setSelected(null)} />
      </Modal>
    </div>
  );
}

const PAY_ROWS = [
  ["full_day", "Full day"],
  ["short_leave", "Short leave"],
  ["half_day", "Half day"],
  ["weekly_off", "Weekly off"],
  ["absent", "Absent"],
  ["missed_punch", "Missed punch"],
];

function SalaryCard({ salary, history }) {
  const max = Math.max(1, ...history.map((h) => h.monthlySalary || h.earned || 0));
  const pct = salary.maxPossible ? Math.round((salary.earned / salary.maxPossible) * 100) : 0;
  return (
    <section className="animate-fade-up grid items-start gap-6 [animation-delay:0.15s] lg:grid-cols-[1.4fr_1fr]">
      <div className="relative overflow-hidden rounded-[28px] bg-[#0b0a1f] p-6 text-white shadow-2xl shadow-indigo-900/20 sm:p-7">
        <div className="animate-blob absolute -right-16 -top-24 h-72 w-72 rounded-full bg-emerald-500/30 blur-[90px]" />
        <div className="animate-blob absolute -bottom-28 left-0 h-64 w-64 rounded-full bg-indigo-600/40 blur-[90px] [animation-delay:-6s]" />
        <div className="bg-grid absolute inset-0 opacity-60" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-indigo-100/60">
              <Icon name="wallet" className="h-4 w-4" /> Salary · {MONTHS[salary.month - 1]} {salary.year}
            </p>
            <p className="mt-3 text-4xl font-extrabold tabular-nums tracking-tight">
              {formatMoney(salary.netPayable ?? salary.earned)}
            </p>
            <p className="mt-1 text-xs text-indigo-100/60">
              {salary.isFinal ? "Earned this month" : `Earned till ${new Date(salary.countedTill).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
              {" · "}base {formatMoney(salary.earned)} of {formatMoney(salary.monthlySalary)}
              {salary.reimbursements > 0 ? ` + ${formatMoney(salary.reimbursements)} approved expenses` : ""}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[10px] font-bold ring-1 ${
              salary.finalized ? "bg-emerald-400/15 text-emerald-300 ring-emerald-400/30" : "bg-amber-400/15 text-amber-200 ring-amber-400/30"
            }`}
          >
            {salary.finalized ? "FINALIZED" : salary.isFinal ? "AWAITING PAYROLL" : "IN PROGRESS"}
          </span>
        </div>

        <div className="relative mt-6 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="animate-grow-x h-full origin-left rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" style={{ width: `${Math.min(100, pct)}%` }} />
        </div>

        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Paid days", salary.paidDays],
            ["Daily rate", formatMoney(salary.dailyRate)],
            ["Approved expenses", formatMoney(salary.reimbursements || 0)],
            ["Deduction", formatMoney(salary.deduction)],
          ].map(([k, v]) => (
            <div key={k} className="glass rounded-2xl p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-100/50">{k}</p>
              <p className="mt-1 text-base font-extrabold tabular-nums">{v}</p>
            </div>
          ))}
        </div>
        {(salary.reimbursementItems || []).length > 0 && (
          <div className="relative mt-4 rounded-2xl border border-white/10 bg-white/5 p-3 text-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-1.5">
              Included Staff Expense Claims
            </p>
            <div className="space-y-1">
              {salary.reimbursementItems.map((c) => (
                <div key={c.id} className="flex items-center justify-between text-indigo-100/90">
                  <span className="truncate">{c.claimNumber} · {c.title} ({c.expenseDate})</span>
                  <b className="tabular-nums text-emerald-300">+{formatMoney(c.amount)}</b>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card flex flex-col p-6">
        <h3 className="font-extrabold text-slate-900">Pay breakdown</h3>
        <p className="text-xs text-slate-400">Days counted for this month&apos;s salary</p>
        <ul className="mt-4 space-y-2">
          {PAY_ROWS.map(([key, label]) => (
            <li key={key} className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-sm">
              <span className="flex items-center gap-2 font-semibold text-slate-600">
                <span className={`h-2 w-2 rounded-full ${statusMeta(key).dot}`} /> {label}
              </span>
              <span className="font-extrabold tabular-nums text-slate-900">{salary.counts?.[key] ?? 0}</span>
            </li>
          ))}
        </ul>

        {history.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Last {history.length} months</p>
            <div className="mt-3 flex h-24 items-end gap-2">
              {[...history].reverse().map((h, i) => (
                <div key={`${h.year}-${h.month}`} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${MONTHS[h.month - 1]} ${h.year}: ${formatMoney(h.earned)}`}>
                  <div
                    className={`animate-bar w-full max-w-8 origin-bottom rounded-lg bg-gradient-to-t ${h.isFinal ? "from-indigo-500 to-violet-400" : "from-emerald-400 to-teal-300"}`}
                    style={{ height: `${Math.max(6, ((h.earned || 0) / max) * 100)}%`, animationDelay: `${0.2 + i * 0.06}s` }}
                  />
                  <span className="text-[10px] font-bold text-slate-400">{MONTHS[h.month - 1].slice(0, 3)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
