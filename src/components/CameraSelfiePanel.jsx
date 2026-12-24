import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import useNow from "../hooks/useNow";
import { errorMessage } from "../api/axios";
import { useAutoLocation } from "../utils/location";

const MAX_WIDTH = 720;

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
 * Shared live camera + automatic GPS location strip used for Punch In, Punch Out & Task Proof.
 */
export default function CameraSelfiePanel({
  actionLabel = "Confirm",
  confirmTone = "emerald",
  onConfirm,
  photoState,
  onPhotoChange,
  disabled = false,
  footerPrefix = null,
  allowUpload = true,
  mode = "selfie", // "selfie" | "proof"
  defaultFacing = "user", // "user" | "environment"
  captureOnly = false,
  onLocationChange = null,
}) {
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraState, setCameraState] = useState("loading");
  const [error, setError] = useState("");
  const [internalPhoto, setInternalPhoto] = useState("");
  const [flash, setFlash] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [facing, setFacing] = useState(defaultFacing);
  const now = useNow();
  const { loading: locLoading, location, retry: retryLocation } = useAutoLocation();

  useEffect(() => {
    onLocationChange?.(location);
  }, [location, onLocationChange]);

  const photo = photoState !== undefined ? photoState : internalPhoto;
  const setPhoto = (val) => {
    if (onPhotoChange) onPhotoChange(val);
    else setInternalPhoto(val);
  };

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
        setError(
          allowUpload
            ? "Camera is not available in this browser. Please upload a selfie below."
            : "Camera is not available in this browser. Please allow camera access to continue.",
        );
        return;
      }
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 720 } },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }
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
            ? allowUpload
              ? "Camera permission was denied. Allow it in your browser settings or upload a selfie."
              : "Camera permission was denied. Please allow camera access and tap Retry."
            : err.name === "NotFoundError"
              ? allowUpload
                ? "No camera was found on this device. You can upload a selfie instead."
                : "No camera was found on this device."
              : allowUpload
                ? "Could not open the camera. Please try again or upload a selfie."
                : "Could not open the camera. Please tap Retry.",
        );
      }
    }

    start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [photo, attempt, allowUpload, facing]);

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) {
      setError("Camera is still getting ready, please wait a second.");
      return;
    }
    const data = shrink(video, video.videoWidth, video.videoHeight, facing === "user" && mode === "selfie");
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
    if (submitting || disabled || !photo) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      await onConfirm(photo, location);
    } catch (err) {
      setSubmitError(errorMessage(err, "Submission failed. Please try again."));
      setSubmitting(false);
    }
  }

  const confirmGradient =
    confirmTone === "rose"
      ? "from-rose-500 to-orange-500 shadow-rose-500/30 hover:shadow-rose-500/50"
      : "from-emerald-500 to-teal-500 shadow-emerald-500/30 hover:shadow-emerald-500/50";

  return (
    <div>
      {/* Auto-Location Status Strip */}
      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <Icon
            name="mapPin"
            className={`h-4 w-4 shrink-0 ${
              locLoading
                ? "animate-pulse text-indigo-500"
                : location?.status === "captured"
                  ? "text-emerald-600"
                  : "text-amber-500"
            }`}
          />
          {locLoading ? (
            <span className="truncate font-medium text-slate-500">Detecting location automatically…</span>
          ) : location?.status === "captured" ? (
            <span className="truncate font-semibold text-slate-700" title={location.address}>
              {location.address}
              {location.accuracy ? <span className="ml-1 text-[11px] font-normal text-slate-400">(±{location.accuracy}m)</span> : null}
            </span>
          ) : (
            <span className="truncate font-medium text-amber-700">
              {location?.status === "denied"
                ? "Location permission denied — tap Retry to share location"
                : "GPS location unavailable on this device"}
            </span>
          )}
        </div>
        {!locLoading && location?.status !== "captured" && (
          <button
            type="button"
            onClick={retryLocation}
            className="shrink-0 cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-600 shadow-xs ring-1 ring-slate-200 hover:bg-indigo-50"
          >
            Retry GPS
          </button>
        )}
      </div>

      {/* Camera / Captured Photo Preview */}
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-950">
        {photo ? (
          <img src={photo} alt="Captured selfie preview" className="animate-scale-in h-full w-full object-cover" />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full ${facing === "user" && mode === "selfie" ? "scale-x-[-1]" : ""} object-cover transition-opacity duration-700 ${
              cameraState === "live" ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {!photo && cameraState === "live" && mode === "selfie" && (
          <div className="pointer-events-none absolute inset-0">
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 300" preserveAspectRatio="none">
              <defs>
                <mask id="face-hole-shared">
                  <rect width="400" height="300" fill="white" />
                  <ellipse cx="200" cy="145" rx="88" ry="112" fill="black" />
                </mask>
                <linearGradient id="ring-shared" x1="0" x2="1">
                  <stop offset="0" stopColor="#818cf8" />
                  <stop offset="1" stopColor="#e879f9" />
                </linearGradient>
              </defs>
              <rect width="400" height="300" fill="rgba(2,6,23,0.45)" mask="url(#face-hole-shared)" />
              <ellipse cx="200" cy="145" rx="88" ry="112" fill="none" stroke="url(#ring-shared)" strokeWidth="2.5" strokeDasharray="8 7" />
            </svg>
            <span className="animate-scan absolute left-1/2 h-0.5 w-44 -translate-x-1/2 rounded-full bg-gradient-to-r from-transparent via-fuchsia-400 to-transparent shadow-[0_0_18px_4px_rgba(232,121,249,0.55)]" />
            {[
              "left-4 top-4 border-l-2 border-t-2 rounded-tl-xl",
              "right-4 top-4 border-r-2 border-t-2 rounded-tr-xl",
              "left-4 bottom-4 border-l-2 border-b-2 rounded-bl-xl",
              "right-4 bottom-4 border-r-2 border-b-2 rounded-br-xl",
            ].map((c) => (
              <span key={c} className={`absolute h-8 w-8 border-white/80 ${c}`} />
            ))}
            <span className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/40 px-3 py-1 text-[10px] font-semibold tracking-wider text-white backdrop-blur">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500 align-middle" />
              LIVE
            </span>
          </div>
        )}

        {!photo && cameraState === "live" && mode === "proof" && (
          <div className="pointer-events-none absolute inset-0">
            {[
              "left-4 top-4 border-l-2 border-t-2 rounded-tl-xl",
              "right-4 top-4 border-r-2 border-t-2 rounded-tr-xl",
              "left-4 bottom-4 border-l-2 border-b-2 rounded-bl-xl",
              "right-4 bottom-4 border-r-2 border-b-2 rounded-br-xl",
            ].map((c) => (
              <span key={c} className={`absolute h-7 w-7 border-white/80 ${c}`} />
            ))}
            <span className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-[10px] font-semibold tracking-wider text-white backdrop-blur">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 align-middle" />
              LIVE CAMERA PROOF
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
        <div className="pointer-events-none absolute bottom-3 left-3 max-w-[85%] rounded-xl bg-black/50 px-3 py-1.5 text-[10px] font-medium text-white backdrop-blur">
          <span className="block">
            {now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} ·{" "}
            {now.toLocaleTimeString("en-IN", { hour12: true })}
          </span>
          {location?.address && <span className="block truncate text-emerald-200">{location.address}</span>}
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

      {allowUpload && <input ref={fileRef} type="file" accept="image/*" capture="user" className="sr-only" onChange={onUpload} />}

      {photo ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          {footerPrefix}
          <button
            type="button"
            onClick={retake}
            disabled={submitting}
            className="inline-flex min-h-12 flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 items-center justify-center gap-2 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            <Icon name="refresh" className="h-4 w-4" /> Retake Photo
          </button>
          {!captureOnly && (
            <button
              type="button"
              onClick={confirm}
              disabled={submitting || disabled}
              className={`group relative inline-flex min-h-12 flex-[1.6] cursor-pointer disabled:cursor-wait disabled:opacity-80 items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r text-sm font-bold text-white shadow-lg transition active:scale-[0.98] ${confirmGradient}`}
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Submitting…
                </>
              ) : (
                <>
                  <Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> {actionLabel}
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 flex items-center justify-between gap-3">
          {allowUpload ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <Icon name="upload" className="h-4 w-4" /> Upload
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCameraState("loading");
                setFacing((f) => (f === "environment" ? "user" : "environment"));
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
              title="Switch camera"
            >
              <Icon name="refresh" className="h-4 w-4" /> Flip Cam
            </button>
          )}

          <button
            type="button"
            onClick={capture}
            disabled={cameraState !== "live"}
            aria-label="Capture selfie"
            className="group relative grid h-[70px] w-[70px] cursor-pointer place-items-center rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 p-1 shadow-xl shadow-violet-500/40 transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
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
  );
}
