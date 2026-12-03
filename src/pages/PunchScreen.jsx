import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Brand, { Avatar } from "../components/Brand";
import Icon from "../components/Icon";
import SelfieModal from "../components/SelfieModal";
import PunchOutModal from "../components/PunchOutModal";
import { useApp } from "../context/appContext";
import useNow from "../hooks/useNow";
import {
  formatClock,
  formatShift,
  formatTime,
  greeting,
  pad,
  workedMs,
} from "../utils/attendance";

export default function PunchScreen() {
  const { user, todayRecord, shift, punchIn, punchOut, logout } = useApp();
  const navigate = useNavigate();
  const now = useNow();
  const [selfieOpen, setSelfieOpen] = useState(false);
  const [outOpen, setOutOpen] = useState(false);

  const punchedIn = Boolean(todayRecord?.in);
  const punchedOut = Boolean(todayRecord?.out);
  const firstName = user.name.split(" ")[0];

  // SelfieModal awaits this: errors are shown inside the modal.
  async function handleSelfie(photo) {
    const rec = await punchIn(photo);
    window.setTimeout(() => {
      setSelfieOpen(false);
      navigate("/dashboard", { replace: true });
    }, 1900);
    return rec;
  }

  async function handlePunchOut() {
    await punchOut();
    setOutOpen(false);
  }

  const h = now.getHours();
  const hh = pad(h % 12 || 12);
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-50">
      {/* background */}
      <div className="pointer-events-none absolute inset-0">
        <div className="animate-blob absolute -left-40 -top-40 h-[30rem] w-[30rem] rounded-full bg-indigo-300/30 blur-[120px]" />
        <div className="animate-blob absolute -right-40 top-20 h-[28rem] w-[28rem] rounded-full bg-fuchsia-300/25 blur-[120px] [animation-delay:-6s]" />
        <div className="bg-grid-light mask-radial absolute inset-0" />
      </div>

      {/* header */}
      <header className="animate-fade-in relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Brand />
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-bold text-slate-900">{user.name}</p>
            <p className="text-[11px] text-slate-400">{user.designation || "Employee"} · {user.employeeId}</p>
          </div>
          <Avatar user={user} photo={todayRecord?.selfie} />
          <button
            type="button"
            onClick={logout}
            className="ml-1 grid h-10 w-10 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            title="Logout"
            aria-label="Logout"
          >
            <Icon name="logout" className="h-[18px] w-[18px]" />
          </button>
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-5xl px-5 pb-14 pt-4 sm:px-8 sm:pt-8">
        {/* greeting + clock */}
        <section className="text-center">
          <p className="animate-fade-up inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200/70">
            <span className={`h-2 w-2 rounded-full ${punchedIn && !punchedOut ? "animate-pulse bg-emerald-500" : "bg-slate-300"}`} />
            {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
          <h1 className="animate-fade-up mt-5 text-3xl font-extrabold tracking-tight text-slate-900 [animation-delay:0.08s] sm:text-4xl">
            {greeting(now)},{" "}
            <span className="bg-gradient-to-r from-indigo-600 to-fuchsia-600 bg-clip-text text-transparent">{firstName}</span>
          </h1>
          <p className="animate-fade-up mt-2 text-sm text-slate-500 [animation-delay:0.14s]">
            {punchedOut
              ? "Your shift is complete for today. Great work!"
              : punchedIn
                ? "You are on duty. Punch out when your shift ends."
                : "Punch in with a selfie to start your day."}
          </p>

          <div className="animate-scale-in mx-auto mt-8 inline-flex items-end gap-1 rounded-[32px] bg-[#0b0a1f] px-8 py-6 text-white shadow-2xl shadow-indigo-900/30 [animation-delay:0.2s] sm:px-12">
            {[hh, mm].map((v, i) => (
              <span key={i} className="flex items-end">
                <span className="text-6xl font-extrabold tabular-nums tracking-tight sm:text-7xl">{v}</span>
                <span className="mx-1 animate-pulse pb-2 text-5xl font-light text-indigo-300/70 sm:text-6xl">:</span>
              </span>
            ))}
            <span key={ss} className="animate-fade-up text-6xl font-extrabold tabular-nums tracking-tight text-shine [animation-duration:0.35s] sm:text-7xl">
              {ss}
            </span>
            <span className="mb-2 ml-3 text-sm font-bold text-indigo-200/70">{h >= 12 ? "PM" : "AM"}</span>
          </div>
          <p className="animate-fade-up mt-4 text-xs font-medium text-slate-400 [animation-delay:0.25s]">
            Shift timing · {formatShift(shift.shiftStart)} – {formatShift(shift.shiftEnd)} · Late after {formatShift(shift.lateAfter)}
          </p>
        </section>

        {/* punch cards */}
        <section className="mt-10 grid gap-5 md:grid-cols-2">
          {/* punch in */}
          <article className="animate-slide-left card group relative overflow-hidden p-6 [animation-delay:0.3s] sm:p-7">
            <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-gradient-to-br from-indigo-400/20 to-violet-400/10 blur-2xl transition group-hover:scale-125" />
            <div className="relative flex items-start justify-between">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
                <Icon name="punchIn" className="h-7 w-7" />
              </span>
              {punchedIn ? (
                <span className={`rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${todayRecord.isLate ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200"}`}>
                  {todayRecord.isLate ? "Late" : "On time"}
                </span>
              ) : (
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-600 ring-1 ring-indigo-100">Pending</span>
              )}
            </div>
            <h2 className="relative mt-6 text-xl font-extrabold text-slate-900">Punch In</h2>
            <p className="relative mt-1 text-sm text-slate-500">
              {punchedIn ? "Your punch-in for today has been recorded." : "Start your shift with selfie verification."}
            </p>
            <div className="relative mt-6 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Punch-in time</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">{formatTime(todayRecord?.in)}</p>
              </div>
              {punchedIn ? (
                <div className="flex items-center gap-2">
                  {todayRecord.selfie && (
                    <img src={todayRecord.selfie} alt="Punch-in selfie" className="h-12 w-12 rounded-2xl object-cover ring-2 ring-emerald-300" />
                  )}
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-500 text-white">
                    <Icon name="check" className="h-6 w-6" strokeWidth={2.6} />
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelfieOpen(true)}
                  className="group/btn relative inline-flex cursor-pointer items-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-indigo-500/30 transition hover:shadow-indigo-500/50 active:scale-95"
                >
                  <span className="animate-pulse-ring absolute inset-0 rounded-2xl bg-indigo-400/40" />
                  <Icon name="camera" className="relative h-[18px] w-[18px]" />
                  <span className="relative">Punch In</span>
                </button>
              )}
            </div>
          </article>

          {/* punch out */}
          <article
            className={`animate-slide-right card group relative overflow-hidden p-6 [animation-delay:0.36s] sm:p-7 ${
              !punchedIn ? "opacity-70" : ""
            }`}
          >
            <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-gradient-to-br from-rose-400/20 to-orange-300/10 blur-2xl transition group-hover:scale-125" />
            <div className="relative flex items-start justify-between">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-lg shadow-rose-500/30">
                <Icon name="punchOut" className="h-7 w-7" />
              </span>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${
                  punchedOut
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : punchedIn
                      ? "bg-rose-50 text-rose-600 ring-rose-100"
                      : "bg-slate-100 text-slate-500 ring-slate-200"
                }`}
              >
                {punchedOut ? "Done" : punchedIn ? "On duty" : "Locked"}
              </span>
            </div>
            <h2 className="relative mt-6 text-xl font-extrabold text-slate-900">Punch Out</h2>
            <p className="relative mt-1 text-sm text-slate-500">
              {punchedOut
                ? "Your shift for today is closed."
                : punchedIn
                  ? "Punch out when your shift ends."
                  : "Punch in first to unlock punch out."}
            </p>
            <div className="relative mt-6 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {punchedOut ? "Punch-out time" : "Working time"}
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
                  {punchedOut ? formatTime(todayRecord.out) : formatClock(workedMs(todayRecord, now.getTime()))}
                </p>
              </div>
              {!punchedOut && (
                <button
                  type="button"
                  disabled={!punchedIn}
                  onClick={() => setOutOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-rose-500/25 transition hover:shadow-rose-500/45 active:scale-95 disabled:cursor-not-allowed disabled:from-slate-300 disabled:to-slate-300 disabled:shadow-none"
                >
                  <Icon name={punchedIn ? "punchOut" : "lock"} className="h-[18px] w-[18px]" />
                  Punch Out
                </button>
              )}
            </div>
          </article>
        </section>

        {punchedIn && (
          <div className="animate-fade-up mt-8 flex justify-center [animation-delay:0.45s]">
            <Link
              to="/dashboard"
              className="group inline-flex items-center gap-2 rounded-2xl bg-[#0b0a1f] px-7 py-4 text-sm font-bold text-white shadow-xl shadow-indigo-900/20 transition hover:shadow-indigo-900/40"
            >
              <Icon name="dashboard" className="h-[18px] w-[18px]" />
              Go to Dashboard
              <Icon name="arrowRight" className="h-4 w-4 transition group-hover:translate-x-1" />
            </Link>
          </div>
        )}
      </div>

      <SelfieModal open={selfieOpen} onClose={() => setSelfieOpen(false)} onConfirm={handleSelfie} />
      <PunchOutModal open={outOpen} onClose={() => setOutOpen(false)} onConfirm={handlePunchOut} record={todayRecord} />
    </main>
  );
}
