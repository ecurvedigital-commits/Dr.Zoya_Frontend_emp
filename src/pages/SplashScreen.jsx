import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Logo } from "../components/Brand";
import { useApp } from "../context/appContext";
import { CLINIC } from "../utils/clinic";
import { healthApi } from "../api/services";
import { errorMessage } from "../api/axios";

const DURATION = 3800;
const HELIX = 26;
const STEPS = [
  [0, "Preparing your clinic workspace…"],
  [35, "Syncing attendance…"],
  [65, "Securing your session…"],
  [92, "Welcome!"],
];
const SPARKLES = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 61 + 7) % 100,
  top: (i * 43 + 13) % 100,
  size: 8 + (i % 4) * 3,
  delay: (i % 7) * 0.45,
}));

// sky-400 -> indigo-400 -> violet-400 across the helix
function helixColor(i) {
  const t = i / (HELIX - 1);
  const stops = [
    [56, 189, 248],
    [129, 140, 248],
    [192, 132, 252],
  ];
  const seg = t < 0.5 ? 0 : 1;
  const local = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const c = stops[seg].map((v, k) => Math.round(v + (stops[seg + 1][k] - v) * local));
  return `rgb(${c.join(",")})`;
}

export default function SplashScreen() {
  const navigate = useNavigate();
  const { user, booting } = useApp();
  const [progress, setProgress] = useState(0);
  const [animDone, setAnimDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [health, setHealth] = useState("checking"); // checking | ok | error
  const [healthError, setHealthError] = useState("");
  const [attempt, setAttempt] = useState(0);

  // loader animation
  useEffect(() => {
    let raf;
    const start = performance.now() + 500; // let the logo land first
    const tick = (t) => {
      const p = Math.min(1, Math.max(0, (t - start) / DURATION));
      setProgress(Math.round((1 - Math.pow(1 - p, 2)) * 100));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setAnimDone(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // make sure the backend is reachable
  useEffect(() => {
    let cancelled = false;
    healthApi
      .check()
      .then(() => !cancelled && setHealth("ok"))
      .catch((err) => {
        if (cancelled) return;
        setHealthError(errorMessage(err));
        setHealth("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // leave once the animation, health check and session restore are all done
  useEffect(() => {
    if (!animDone || booting || health !== "ok") return undefined;
    let timer = window.setTimeout(() => {
      setLeaving(true);
      timer = window.setTimeout(() => navigate(user ? "/attendance" : "/login", { replace: true }), 750);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [animDone, booting, health, navigate, user]);

  function retry() {
    setHealth("checking");
    setHealthError("");
    setAttempt((a) => a + 1);
  }

  const status =
    animDone && health === "checking" ? "Connecting to server…" : [...STEPS].reverse().find(([at]) => progress >= at)[1];
  const lit = Math.round((progress / 100) * HELIX);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-between overflow-hidden bg-[#060816] px-6 py-10 text-white">
      {/* ---------- ambient background ---------- */}
      <div className="pointer-events-none absolute inset-0">
        <div className="animate-blob absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-sky-500/25 blur-[130px]" />
        <div className="animate-blob absolute -right-40 top-1/4 h-[30rem] w-[30rem] rounded-full bg-violet-600/30 blur-[130px] [animation-delay:-5s]" />
        <div className="animate-blob absolute -bottom-48 left-1/4 h-[30rem] w-[30rem] rounded-full bg-indigo-600/30 blur-[130px] [animation-delay:-9s]" />
        <div className="bg-grid mask-radial absolute inset-0 opacity-70" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,#060816_85%)]" />
        {SPARKLES.map((s, i) => (
          <svg
            key={i}
            viewBox="0 0 24 24"
            className="animate-twinkle absolute text-sky-200"
            style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }}
            aria-hidden="true"
          >
            <path d="M12 0c.6 6.5 5.5 11.4 12 12-6.5.6-11.4 5.5-12 12-.6-6.5-5.5-11.4-12-12C6.5 11.4 11.4 6.5 12 0Z" fill="currentColor" />
          </svg>
        ))}
      </div>

      <div
        className={`relative z-10 flex w-full flex-1 flex-col items-center justify-between transition-all duration-700 ease-[cubic-bezier(0.65,0,0.35,1)] ${
          leaving ? "-translate-y-6 scale-[1.04] opacity-0 blur-md" : ""
        }`}
      >
        {/* badge */}
        <div className="animate-fade-in flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-[10px] font-bold tracking-[0.32em] text-sky-100/80 backdrop-blur-md">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </span>
          {CLINIC.portal.toUpperCase()}
        </div>

        <section className="flex flex-col items-center text-center">
          {/* ---------- emblem ---------- */}
          <div className="animate-rise relative grid h-48 w-48 place-items-center">
            <div className="animate-spin-slow absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,transparent_0%,#38bdf8_18%,#818cf8_32%,#c084fc_46%,transparent_60%)] opacity-70 blur-2xl [animation-duration:6s]" />
            <div className="animate-spin-slow absolute inset-3 rounded-full bg-[conic-gradient(from_0deg,transparent_0%,#38bdf8_18%,#818cf8_32%,#c084fc_46%,transparent_60%)] [animation-duration:6s]" />
            <div className="absolute inset-[14px] rounded-full bg-[#060816]" />
            <div className="absolute inset-[14px] rounded-full bg-[radial-gradient(circle_at_50%_30%,rgba(129,140,248,0.25),transparent_70%)]" />
            <span className="animate-pulse-ring absolute inset-12 rounded-[30px] bg-indigo-500/30" />
            <div className="animate-pop relative [animation-delay:0.2s]">
              <Logo size={96} animated />
              <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[29px]">
                <span className="animate-sweep absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent [animation-delay:1.6s]" />
              </span>
            </div>
          </div>

          {/* ---------- wordmark ---------- */}
          <h1 className="mt-8 flex overflow-hidden pb-1 text-7xl font-extrabold leading-none tracking-tight sm:text-8xl">
            {CLINIC.short.split("").map((ch, i) => (
              <span
                key={i}
                className="wordmark-letter inline-block"
                style={{ animationDelay: `${0.7 + i * 0.12}s, 0s` }}
              >
                {ch}
              </span>
            ))}
          </h1>

          <p className="animate-tracking-in mt-4 whitespace-nowrap pl-[0.42em] text-[11px] font-bold tracking-[0.42em] text-sky-100/90 [animation-delay:1.1s] sm:text-sm">
            {CLINIC.tagline}
          </p>

          <div className="animate-fade-up mt-6 flex items-center gap-4 [animation-delay:1.6s]">
            <span className="h-px w-14 bg-gradient-to-r from-transparent via-sky-300/60 to-sky-300/60" />
            <span className="font-signature text-2xl text-indigo-100 sm:text-[28px]">{CLINIC.doctor}</span>
            <span className="h-px w-14 bg-gradient-to-l from-transparent via-violet-300/60 to-violet-300/60" />
          </div>
          <p className="animate-fade-up mt-2 text-xs text-indigo-100/50 [animation-delay:1.8s]">
            Advanced skin &amp; dental care — staff workspace
          </p>

          {/* ---------- DNA helix loader ---------- */}
          <div className="animate-fade-up mt-12 flex flex-col items-center [animation-delay:1.9s]">
            <div className="flex h-16 items-center gap-[7px]" aria-hidden="true">
              {Array.from({ length: HELIX }).map((_, i) => {
                const on = i < lit;
                const color = on ? helixColor(i) : "rgba(255,255,255,0.22)";
                const delay = `${-i * 0.11}s`;
                return (
                  <div key={i} className="relative h-full w-2.5">
                    <span
                      className="helix-bar absolute left-1/2 top-1/2 -ml-px -mt-[22px] h-[44px] w-[2px] rounded-full"
                      style={{ animationDelay: delay, background: on ? `linear-gradient(${color}, transparent, ${color})` : "rgba(255,255,255,0.08)" }}
                    />
                    <span
                      className="helix-dot absolute left-0 top-1/2 -mt-[5px] h-2.5 w-2.5 rounded-full transition-colors duration-300"
                      style={{ animationDelay: delay, background: color, boxShadow: on ? `0 0 12px ${color}` : "none" }}
                    />
                    <span
                      className="helix-dot absolute left-0 top-1/2 -mt-[5px] h-2.5 w-2.5 rounded-full transition-colors duration-300"
                      style={{ animationDelay: `${-i * 0.11 - 1.2}s`, background: color, boxShadow: on ? `0 0 12px ${color}` : "none" }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-5 flex w-72 items-center justify-between text-[11px] font-medium" role="status">
              <span key={status} className="animate-fade-in text-indigo-100/60">{status}</span>
              <span className="tabular-nums font-bold text-white">{progress}%</span>
            </div>
            {health === "error" && animDone && (
              <div className="animate-scale-in mt-6 flex w-80 flex-col items-center gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-5 py-4 text-center backdrop-blur-md">
                <p className="text-xs font-semibold text-rose-100">Can&apos;t reach the server</p>
                <p className="text-[11px] text-rose-100/70">{healthError}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="cursor-pointer rounded-xl bg-white px-4 py-1.5 text-xs font-bold text-[#060816] transition hover:bg-sky-100"
                >
                  Try again
                </button>
              </div>
            )}
          </div>
        </section>

        <footer className="animate-fade-in flex flex-col items-center gap-1 text-[11px] text-indigo-100/35 [animation-delay:2s]">
          <span className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" />
            </svg>
            Secure staff access
          </span>
          <span>© {new Date().getFullYear()} {CLINIC.name}</span>
        </footer>
      </div>
    </main>
  );
}
