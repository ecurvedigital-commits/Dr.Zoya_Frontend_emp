import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import Icon from "./Icon";
import useNow from "../hooks/useNow";
import { formatTime } from "../utils/attendance";
import { errorMessage } from "../api/axios";

const MAX_WIDTH = 720; // keeps the upload small (API limit is 5 MB)

function shrink(source, width, height, mirror) {
  const scale = Math.min(1, MAX_WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

/**
 * Camera popup used for punch in. Awaits onConfirm(photoDataUrl) (the API call),
 * then shows a success state; if it throws, the error is shown and the user can retry.
 */
export default function SelfieModal({ open, onClose, onConfirm, title = "Selfie Verification", actionLabel = "Confirm Punch In" }) {
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-xl" label={title}>
      {open && <SelfieBody onClose={onClose} onConfirm={onConfirm} title={title} actionLabel={actionLabel} />}
    </Modal>
  );
}

function SelfieBody({ onClose, onConfirm, title, actionLabel }) {
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraState, setCameraState] = useState("loading"); // loading | live | error
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState("");
  const [flash, setFlash] = useState(0);
  const [done, setDone] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const now = useNow();

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (photo) return undefined;
    let cancelled = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState("error");
        setError("Camera is not available in this browser. Please upload a selfie below.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState("live");
        setError("");
      } catch (err) {
        if (cancelled) return;
        setCameraState("error");
        setError(
          err.name === "NotAllowedError" || err.name === "SecurityError"
            ? "Camera permission was denied. Allow it in your browser settings or upload a selfie."
            : err.name === "NotFoundError"
              ? "No camera was found on this device. You can upload a selfie instead."
              : "Could not open the camera. Please try again or upload a selfie.",
        );
      }
    }

    start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [photo, attempt]);

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) {
      setError("Camera is still getting ready, please wait a second.");
      return;
    }
    const data = shrink(video, video.videoWidth, video.videoHeight, true);
    if (!data) return;
    setFlash((f) => f + 1);
    setPhoto(data);
    stopCamera();
  }

  function onUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const data = shrink(img, img.naturalWidth, img.naturalHeight, false);
      URL.revokeObjectURL(url);
      if (data) {
        stopCamera();
        setPhoto(data);
        setError("");
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("This photo could not be read. Please try another one.");
    };
    img.src = url;
  }

  function retake() {
    setSubmitError("");
    setPhoto("");
    setCameraState("loading");
  }

  async function confirm() {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const rec = await onConfirm(photo);
      setDone(rec || { in: new Date().toISOString() });
    } catch (err) {
      setSubmitError(errorMessage(err, "Punch in failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="overflow-hidden rounded-[28px] bg-white p-8 text-center shadow-2xl sm:p-10">
        <div className="relative mx-auto grid h-28 w-28 place-items-center">
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-emerald-400/40" />
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-emerald-400/30 [animation-delay:0.8s]" />
          <div className="animate-pop relative h-28 w-28 overflow-hidden rounded-full ring-4 ring-emerald-400 ring-offset-4">
            <img src={photo} alt="Your verified selfie" className="h-full w-full object-cover" />
          </div>
          <span className="animate-pop absolute -bottom-1 -right-1 grid h-10 w-10 place-items-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-white [animation-delay:0.25s]">
            <Icon name="check" className="h-5 w-5" strokeWidth={3} />
          </span>
        </div>
        <h3 className="animate-fade-up mt-7 text-2xl font-extrabold tracking-tight text-slate-900 [animation-delay:0.3s]">
          Punched in successfully!
        </h3>
        <p className="animate-fade-up mt-2 text-sm text-slate-500 [animation-delay:0.4s]">
          Your punch-in time{" "}
          <span className="font-bold text-emerald-600">{formatTime(done.in)}</span> has been recorded.
        </p>
        <div className="animate-fade-up mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-slate-100 [animation-delay:0.5s]">
          <span className="animate-grow-x block h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-400 to-teal-500" />
        </div>
        <p className="mt-3 text-xs font-medium text-slate-400">Opening your dashboard…</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[28px] bg-white shadow-2xl">
      {/* header */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-md shadow-indigo-500/30">
            <Icon name="camera" className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-400">
              {photo ? "Step 2 of 2 · Review your photo" : "Step 1 of 2 · Keep your face inside the frame"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
          disabled={submitting}
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>

      {/* viewport */}
      <div className="p-4 sm:p-6">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-950">
          {photo ? (
            <img src={photo} alt="Captured selfie preview" className="animate-scale-in h-full w-full object-cover" />
          ) : (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full scale-x-[-1] object-cover transition-opacity duration-700 ${
                cameraState === "live" ? "opacity-100" : "opacity-0"
              }`}
            />
          )}

          {/* face guide + scanning line */}
          {!photo && cameraState === "live" && (
            <div className="pointer-events-none absolute inset-0">
              <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 300" preserveAspectRatio="none">
                <defs>
                  <mask id="face-hole">
                    <rect width="400" height="300" fill="white" />
                    <ellipse cx="200" cy="145" rx="88" ry="112" fill="black" />
                  </mask>
                </defs>
                <rect width="400" height="300" fill="rgba(2,6,23,0.45)" mask="url(#face-hole)" />
                <ellipse
                  cx="200" cy="145" rx="88" ry="112"
                  fill="none" stroke="url(#ring)" strokeWidth="2.5" strokeDasharray="8 7"
                  className="origin-center"
                />
                <defs>
                  <linearGradient id="ring" x1="0" x2="1">
                    <stop offset="0" stopColor="#818cf8" />
                    <stop offset="1" stopColor="#e879f9" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="animate-scan absolute left-1/2 h-0.5 w-44 -translate-x-1/2 rounded-full bg-gradient-to-r from-transparent via-fuchsia-400 to-transparent shadow-[0_0_18px_4px_rgba(232,121,249,0.55)]" />
              {/* corner brackets */}
              {["left-4 top-4 border-l-2 border-t-2 rounded-tl-xl", "right-4 top-4 border-r-2 border-t-2 rounded-tr-xl", "left-4 bottom-4 border-l-2 border-b-2 rounded-bl-xl", "right-4 bottom-4 border-r-2 border-b-2 rounded-br-xl"].map((c) => (
                <span key={c} className={`absolute h-8 w-8 border-white/80 ${c}`} />
              ))}
              <span className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/40 px-3 py-1 text-[10px] font-semibold tracking-wider text-white backdrop-blur">
                <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500 align-middle" />
                LIVE
              </span>
            </div>
          )}

          {!photo && cameraState === "loading" && (
            <div className="absolute inset-0 grid place-items-center text-center text-xs text-white/70">
              <div>
                <span className="mx-auto mb-3 block h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-fuchsia-400" />
                Starting camera…
              </div>
            </div>
          )}

          {!photo && cameraState === "error" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10 text-white">
                <Icon name="camera" className="h-7 w-7" />
              </span>
              <p className="mt-4 text-sm font-semibold text-white">Camera preview unavailable</p>
              <p className="mt-1 max-w-xs text-xs leading-5 text-white/60">{error}</p>
            </div>
          )}

          {/* timestamp watermark */}
          <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl bg-black/45 px-3 py-1.5 text-[10px] font-medium text-white backdrop-blur">
            {now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} ·{" "}
            {now.toLocaleTimeString("en-IN", { hour12: true })}
          </div>

          {photo && (
            <span className="animate-pop absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-white shadow-lg">
              <Icon name="check" className="h-3 w-3" strokeWidth={3} /> Captured
            </span>
          )}
          {flash > 0 && <span key={flash} className="animate-flash pointer-events-none absolute inset-0 bg-white" />}
        </div>

        {error && cameraState !== "error" && (
          <p className="animate-fade-up mt-3 rounded-xl bg-amber-50 px-4 py-2.5 text-xs text-amber-800 ring-1 ring-amber-200">{error}</p>
        )}

        {submitError && (
          <p className="animate-fade-up mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200" role="alert">
            <Icon name="alert" className="h-4 w-4 shrink-0" /> {submitError}
          </p>
        )}

        <input ref={fileRef} type="file" accept="image/*" capture="user" className="sr-only" onChange={onUpload} />

        {/* actions */}
        {photo ? (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={retake}
              disabled={submitting}
              className="inline-flex min-h-12 flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 items-center justify-center gap-2 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              <Icon name="refresh" className="h-4 w-4" /> Retake
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={submitting}
              className="group relative inline-flex min-h-12 flex-[1.6] cursor-pointer disabled:cursor-wait disabled:opacity-80 items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-sm font-bold text-white shadow-lg shadow-emerald-500/30 transition hover:shadow-emerald-500/50 active:scale-[0.98]"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Uploading selfie…
                </>
              ) : (
                <>
                  <Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> {actionLabel}
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <Icon name="upload" className="h-4 w-4" /> Upload
            </button>

            <button
              type="button"
              onClick={capture}
              disabled={cameraState !== "live"}
              aria-label="Capture selfie"
              className="group relative grid h-[74px] w-[74px] cursor-pointer place-items-center rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 p-1 shadow-xl shadow-violet-500/40 transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {cameraState === "live" && <span className="animate-pulse-ring absolute inset-0 rounded-full bg-violet-400/50" />}
              <span className="relative grid h-full w-full place-items-center rounded-full border-[3px] border-white bg-white/10 transition group-hover:bg-white/25">
                <Icon name="camera" className="h-6 w-6 text-white" />
              </span>
            </button>

            {cameraState === "error" ? (
              <button
                type="button"
                onClick={() => {
                  setCameraState("loading");
                  setAttempt((a) => a + 1);
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50"
              >
                <Icon name="refresh" className="h-4 w-4" /> Retry
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 text-xs font-medium text-slate-400">
                <Icon name="shield" className="h-4 w-4" /> Secure
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
