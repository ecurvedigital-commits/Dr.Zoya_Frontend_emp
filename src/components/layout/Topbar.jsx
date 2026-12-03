import { useState } from "react";
import { useLocation } from "react-router-dom";
import Icon from "../Icon";
import { Avatar } from "../Brand";
import PunchOutModal from "../PunchOutModal";
import { useApp } from "../../context/appContext";
import useNow from "../../hooks/useNow";
import { formatClock, workedMs } from "../../utils/attendance";

const TITLES = {
  "/dashboard": ["Dashboard", "Overview"],
  "/hrms": ["HRMS", "Attendance calendar"],
};

export default function Topbar({ onMenu }) {
  const { user, todayRecord, punchOut } = useApp();
  const { pathname } = useLocation();
  const now = useNow();
  const [outOpen, setOutOpen] = useState(false);
  const [title, crumb] = TITLES[pathname] || ["Employee Portal", ""];
  const onDuty = todayRecord?.in && !todayRecord?.out;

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
          <div className="hidden items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 md:flex">
            <Icon name="clock" className="h-4 w-4 text-indigo-500" />
            <span className="text-sm font-bold tabular-nums text-slate-800">
              {now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true })}
            </span>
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
              <p className="text-[11px] text-slate-400">{user.designation || "Employee"}</p>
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
