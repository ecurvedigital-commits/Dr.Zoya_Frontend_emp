import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import Brand from "../components/Brand";
import Icon from "../components/Icon";
import { useApp } from "../context/appContext";
import { errorMessage } from "../api/axios";
import { CLINIC } from "../utils/clinic";

function Field({ id, label, icon, error, children, right }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-bold tracking-wide text-slate-700">
          {label}
        </label>
        {right}
      </div>
      <div className="group relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 transition group-focus-within:text-indigo-500">
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
        {children}
        <span className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 shadow-[0_0_0_4px_rgba(99,102,241,0.12)] transition group-focus-within:opacity-100" />
      </div>
      {error && <p className="animate-fade-up mt-1.5 text-xs font-medium text-rose-500">{error}</p>}
    </div>
  );
}

const inputCls =
  "w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:bg-white focus:outline-none";

export default function LoginScreen() {
  const { user, login } = useApp();
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState({});
  const [shake, setShake] = useState(0);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");

  if (user && !loading) return <Navigate to="/attendance" replace />;

  async function submit(e) {
    e.preventDefault();
    setNotice("");
    const next = {};
    if (!id.trim()) next.id = "Enter your Employee ID or email";
    if (!password) next.password = "Enter your password";
    setErrors(next);
    if (Object.keys(next).length) {
      setShake((s) => s + 1);
      return;
    }
    setLoading(true);
    try {
      await login(id, password, remember);
      navigate("/attendance", { replace: true });
    } catch (err) {
      setLoading(false);
      setShake((s) => s + 1);
      if (err?.code === "VALIDATION_ERROR" && err.details) {
        setErrors({ id: err.details.loginId, password: err.details.password });
      }
      setNotice(errorMessage(err, "Sign in failed. Please try again."));
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_1fr]">
      {/* ---------- left showcase ---------- */}
      <section className="relative hidden overflow-hidden bg-[#0b0a1f] p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0">
          <div className="animate-blob absolute -left-24 -top-24 h-96 w-96 rounded-full bg-indigo-600/45 blur-[100px]" />
          <div className="animate-blob absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-fuchsia-600/35 blur-[100px] [animation-delay:-6s]" />
          <div className="bg-grid mask-radial absolute inset-0" />
        </div>

        <div className="animate-slide-left relative z-10">
          <Brand dark size={44} />
        </div>

        <div className="relative z-10 my-auto grid grid-cols-[1fr_auto] items-center gap-10 xl:gap-14">
          <div>
            <span className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[10px] font-bold tracking-[0.24em] text-indigo-200 backdrop-blur">
              <Icon name="sparkles" className="h-3.5 w-3.5 text-fuchsia-300" /> EMPLOYEE PORTAL
            </span>
            <h1 className="animate-fade-up mt-6 text-4xl font-extrabold leading-[1.1] tracking-tight [animation-delay:0.1s] xl:text-5xl">
              Healthy smiles,
              <br />
              <span className="text-shine">happy team.</span>
            </h1>
            <p className="animate-fade-up mt-5 max-w-sm text-sm leading-relaxed text-indigo-100/60 [animation-delay:0.2s]">
              Selfie-verified attendance, live working hours and a month-wise HRMS
              calendar — all in one premium dashboard.
            </p>

            <div className="animate-fade-up mt-9 space-y-3.5 [animation-delay:0.3s]">
              {[
                ["fingerprint", "Selfie punch-in", "Daily attendance verified with a photo"],
                ["calendarCheck", "HRMS calendar", "Present, absent and late — month-wise"],
                ["timer", "Live hours", "Your shift time is tracked in real time"],
              ].map(([icon, title, sub]) => (
                <div key={title} className="flex items-center gap-3.5">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-indigo-200">
                    <Icon name={icon} className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="text-xs text-indigo-100/50">{sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* floating glass preview cards (illustration) */}
          <div className="relative hidden h-[420px] w-60 xl:block" aria-hidden="true">
            <div className="glass animate-float absolute right-0 top-0 w-56 rounded-3xl p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold tracking-widest text-indigo-200/70">PUNCH IN</span>
                <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[9px] font-bold text-emerald-300">ON TIME</span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tabular-nums">09:58</p>
              <p className="text-xs text-indigo-100/50">AM · Selfie verified</p>
            </div>

            <div className="glass animate-float-slow absolute left-0 top-40 w-52 rounded-3xl p-5 shadow-2xl [animation-delay:-3s]">
              <p className="text-[10px] font-bold tracking-widest text-indigo-200/70">THIS MONTH</p>
              <div className="mt-3 flex items-center gap-4">
                <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3.5" />
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#lg)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="94 100" pathLength="100" />
                  <defs>
                    <linearGradient id="lg"><stop stopColor="#818cf8" /><stop offset="1" stopColor="#e879f9" /></linearGradient>
                  </defs>
                </svg>
                <div>
                  <p className="text-2xl font-extrabold">94%</p>
                  <p className="text-[11px] text-indigo-100/50">Attendance</p>
                </div>
              </div>
            </div>

            <div className="glass animate-float absolute bottom-0 right-2 w-56 rounded-3xl p-4 shadow-2xl [animation-delay:-1.5s]">
              <div className="flex items-end gap-1.5">
                {[60, 85, 70, 95, 80, 40].map((h, i) => (
                  <span
                    key={i}
                    className="animate-bar block w-full origin-bottom rounded-md bg-gradient-to-t from-sky-400 via-indigo-500 to-violet-500"
                    style={{ height: h * 0.6, animationDelay: `${0.6 + i * 0.1}s` }}
                  />
                ))}
              </div>
              <p className="mt-3 text-[11px] font-semibold text-indigo-100/70">Weekly working hours</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-indigo-100/40">© {new Date().getFullYear()} {CLINIC.name} · All rights reserved</p>
      </section>

      {/* ---------- right form ---------- */}
      <section className="relative flex flex-col overflow-hidden px-6 py-8 sm:px-12">
        <div className="bg-grid-light mask-radial pointer-events-none absolute inset-0" />
        <div className="relative lg:hidden">
          <Brand />
        </div>

        <div className="relative mx-auto my-auto w-full max-w-[400px] py-10">
          <div className="animate-fade-up">
            <span className="inline-grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <Icon name="user" className="h-6 w-6" />
            </span>
            <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900">Welcome back 👋</h2>
            <p className="mt-2 text-sm text-slate-500">Sign in to your {CLINIC.name} staff account.</p>
          </div>

          <form
            key={shake}
            noValidate
            onSubmit={submit}
            className={`mt-9 space-y-5 ${shake ? "animate-shake" : ""}`}
          >
            <div className="animate-fade-up [animation-delay:0.08s]">
              <Field id="tid" label="Employee ID / Email" icon="mail" error={errors.id}>
                <input
                  id="tid"
                  autoComplete="username"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  placeholder="DNA-1001 or name@dnaclinic.in"
                  className={`${inputCls} ${errors.id ? "border-rose-300" : ""}`}
                />
              </Field>
            </div>

            <div className="animate-fade-up [animation-delay:0.16s]">
              <Field
                id="pwd"
                label="Password"
                icon="lock"
                error={errors.password}
                right={
                  <button
                    type="button"
                    onClick={() => setNotice("Please contact the clinic admin to reset your password.")}
                    className="cursor-pointer text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    Forgot?
                  </button>
                }
              >
                <input
                  id="pwd"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${inputCls} pr-12 ${errors.password ? "border-rose-300" : ""}`}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  <Icon name={show ? "eyeOff" : "eye"} className="h-[18px] w-[18px]" />
                </button>
              </Field>
            </div>

            <label className="animate-fade-up flex cursor-pointer select-none items-center gap-2.5 text-sm text-slate-600 [animation-delay:0.24s]">
              <span
                className={`grid h-5 w-5 place-items-center rounded-md border transition ${
                  remember ? "border-indigo-500 bg-indigo-500 text-white" : "border-slate-300 bg-white"
                }`}
              >
                {remember && <Icon name="check" className="animate-pop h-3.5 w-3.5" strokeWidth={3} />}
              </span>
              <input type="checkbox" className="sr-only" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              Remember me
            </label>

            <button
              type="submit"
              disabled={loading}
              className="animate-fade-up group relative flex w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-[length:200%_100%] py-4 text-sm font-bold text-white shadow-xl shadow-indigo-500/30 transition-all [animation-delay:0.32s] hover:bg-right hover:shadow-indigo-500/50 active:scale-[0.99] disabled:cursor-wait"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Signing in…
                </>
              ) : (
                <>
                  Sign in
                  <Icon name="arrowRight" className="h-4 w-4 transition group-hover:translate-x-1" />
                </>
              )}
            </button>

            {notice && (
              <p className="animate-fade-up flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 ring-1 ring-rose-100" role="alert">
                <Icon name="alert" className="h-4 w-4 shrink-0" />
                {notice}
              </p>
            )}
          </form>

          <div className="animate-fade-up mt-8 flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500 [animation-delay:0.4s]">
            <Icon name="shield" className="h-5 w-5 shrink-0 text-emerald-500" />
            <span>
              Sign in with the Employee ID and password given by the clinic admin.
            </span>
          </div>
        </div>

        <p className="relative text-center text-xs text-slate-400">Need help? Contact the clinic admin.</p>
      </section>
    </main>
  );
}
