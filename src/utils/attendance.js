// Attendance helpers: formatting, status styles and API -> UI mapping.
import { assetUrl } from "../api/axios";

/** Used only until /attendance/today returns the real shift settings. */
export const DEFAULT_SHIFT = {
  shiftStart: "10:00",
  shiftEnd: "19:00",
  breakMinutes: 60,
  lateAfter: "10:15",
  weeklyOff: [0],
  fullDayMinutes: 540,
  shortLeaveMinutes: 420,
  halfDayMinutes: 330,
  timezone: "Asia/Kolkata",
};

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const pad = (n) => String(n).padStart(2, "0");

export const dateKey = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseKey = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const toMinutes = (hhmm = "00:00") => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const formatShift = (hhmm) => {
  const d = new Date();
  d.setHours(0, toMinutes(hhmm), 0, 0);
  return formatTime(d);
};

export function formatTime(value) {
  if (!value) return "--:--";
  return new Date(value).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatDuration(ms) {
  if (ms == null || ms <= 0) return "0h 00m";
  const mins = Math.floor(ms / 60000);
  return `${Math.floor(mins / 60)}h ${pad(mins % 60)}m`;
}

export const formatMinutes = (min) => formatDuration((min || 0) * 60000);

export function formatClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function formatMoney(value) {
  if (value == null) return "—";
  return `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Milliseconds worked; live (until `now`) while still on duty, summed across all sessions. */
export function workedMs(rec, now = Date.now()) {
  if (!rec?.in) return 0;
  if (Array.isArray(rec.sessions) && rec.sessions.length > 0) {
    let total = 0;
    for (const s of rec.sessions) {
      if (!s?.punchInAt) continue;
      const start = new Date(s.punchInAt).getTime();
      const end = s.punchOutAt ? new Date(s.punchOutAt).getTime() : now;
      total += Math.max(0, end - start);
    }
    return total;
  }
  const end = rec.out ? new Date(rec.out).getTime() : now;
  return Math.max(0, end - new Date(rec.in).getTime());
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** Status a punch-out after `minutes` would give (same rule as the backend). */
export function statusForMinutes(minutes, shift = DEFAULT_SHIFT) {
  if (minutes >= shift.fullDayMinutes) return "full_day";
  if (minutes >= shift.shortLeaveMinutes) return "short_leave";
  if (minutes >= shift.halfDayMinutes) return "half_day";
  return "absent";
}

/** API attendance record -> the shape the UI uses. */
export function toRecord(api) {
  if (!api) return null;
  return {
    id: api.id,
    date: api.date,
    in: api.punchInAt,
    lastIn: api.lastPunchInAt || api.punchInAt,
    out: api.punchOutAt,
    selfie: assetUrl(api.selfieUrl),
    outSelfie: assetUrl(api.outSelfieUrl),
    inLocation: api.inLocation || null,
    outLocation: api.outLocation || null,
    sessions: Array.isArray(api.sessions)
      ? api.sessions.map((s) => ({
          ...s,
          selfie: assetUrl(s.selfieUrl),
          outSelfie: assetUrl(s.outSelfieUrl),
        }))
      : [],
    reLoginCount: api.reLoginCount || 0,
    status: api.status,
    workedMinutes: api.workedMinutes,
    isLate: Boolean(api.isLate),
    edited: api.edited || null,
  };
}

/** API Day object -> UI day ({ date: Date, key, status, weight, rec }). */
export function toDay(api) {
  return {
    key: api.date,
    date: parseKey(api.date),
    status: api.status,
    weight: api.weight,
    rec: toRecord(api.record),
  };
}

const style = (label, short, color) => {
  const c = {
    emerald: ["bg-emerald-500", "bg-emerald-50 text-emerald-700 ring-emerald-200", "bg-emerald-50/70 ring-emerald-100 hover:ring-emerald-300", "from-emerald-400 to-emerald-500"],
    amber: ["bg-amber-500", "bg-amber-50 text-amber-700 ring-amber-200", "bg-amber-50/70 ring-amber-100 hover:ring-amber-300", "from-amber-300 to-amber-500"],
    orange: ["bg-orange-500", "bg-orange-50 text-orange-700 ring-orange-200", "bg-orange-50/70 ring-orange-100 hover:ring-orange-300", "from-orange-300 to-orange-500"],
    rose: ["bg-rose-500", "bg-rose-50 text-rose-700 ring-rose-200", "bg-rose-50/70 ring-rose-100 hover:ring-rose-300", "from-rose-300 to-rose-400"],
    slate: ["bg-slate-400", "bg-slate-100 text-slate-600 ring-slate-200", "bg-slate-100/60 ring-slate-100 hover:ring-slate-300", "from-slate-200 to-slate-300"],
    sky: ["bg-sky-500", "bg-sky-50 text-sky-700 ring-sky-200", "bg-sky-50/70 ring-sky-200 hover:ring-sky-400", "from-sky-300 to-sky-500"],
    indigo: ["bg-indigo-500", "bg-indigo-50 text-indigo-700 ring-indigo-200", "bg-white ring-indigo-200 hover:ring-indigo-400", "from-indigo-200 to-indigo-300"],
    light: ["bg-slate-200", "bg-white text-slate-400 ring-slate-200", "bg-white ring-slate-100 hover:ring-slate-200", "from-slate-100 to-slate-200"],
  }[color];
  return { label, short, dot: c[0], chip: c[1], cell: c[2], bar: c[3] };
};

export const STATUS = {
  full_day: style("Full day", "P", "emerald"),
  short_leave: style("Short leave", "SL", "amber"),
  half_day: style("Half day", "HD", "orange"),
  paid_leave: style("Paid leave", "PL", "indigo"),
  unpaid_leave: style("Unpaid leave", "UL", "slate"),
  absent: style("Absent", "A", "rose"),
  missed_punch: style("Missed punch", "MP", "rose"),
  weekly_off: style("Weekly off", "WO", "slate"),
  on_duty: style("On duty", "", "sky"),
  pending: style("Not punched", "", "indigo"),
  upcoming: style("Upcoming", "", "light"),
  not_joined: style("Not joined", "", "light"),
  inactive: style("Inactive", "", "light"),
};

export const statusMeta = (status) => STATUS[status] || STATUS.upcoming;

export const LEGEND = ["full_day", "short_leave", "half_day", "absent", "missed_punch", "weekly_off", "on_duty", "pending"];

export const initials = (name = "") =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
