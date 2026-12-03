import { useId } from "react";
import useCountUp from "../hooks/useCountUp";

export default function ProgressRing({ value, size = 120, stroke = 10, label = "Attendance", dark = false }) {
  const id = useId();
  const shown = useCountUp(value);
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" stroke={dark ? "rgba(255,255,255,0.12)" : "#eef2ff"} strokeWidth={stroke} />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={`${shown} 100`}
        />
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#6366f1" />
            <stop offset="0.6" stopColor="#a855f7" />
            <stop offset="1" stopColor="#e879f9" />
          </linearGradient>
        </defs>
      </svg>
      <div className="text-center">
        <p className={`text-2xl font-extrabold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{shown}%</p>
        <p className={`text-[10px] font-bold uppercase tracking-wider ${dark ? "text-indigo-100/60" : "text-slate-400"}`}>{label}</p>
      </div>
    </div>
  );
}
