import { useCallback, useEffect, useState } from "react";

function pickAddressLabel(data) {
  if (!data) return null;
  const a = data.address || {};
  const parts = [
    a.road || a.neighbourhood || a.suburb || a.residential || a.hamlet,
    a.city || a.town || a.village || a.county || a.state_district,
    a.state,
  ]
    .map((x) => (x ? String(x).trim() : ""))
    .filter(Boolean);
  const uniq = [...new Set(parts)];
  if (uniq.length) return uniq.join(", ").slice(0, 260);
  if (data.display_name) return String(data.display_name).split(",").slice(0, 4).join(",").trim().slice(0, 260);
  return null;
}

async function reverseGeocode(lat, lng) {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=16`,
      {
        headers: { "Accept-Language": "en" },
        signal: controller.signal,
      },
    );
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    return pickAddressLabel(await resp.json());
  } catch {
    return null;
  }
}

export async function fetchAutoLocation() {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return { lat: null, lng: null, accuracy: null, address: null, status: "unavailable" };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null;
        const resolved = await reverseGeocode(lat, lng);
        resolve({
          lat,
          lng,
          accuracy,
          address: resolved || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          status: "captured",
        });
      },
      (err) => {
        const denied = err && err.code === 1;
        resolve({
          lat: null,
          lng: null,
          accuracy: null,
          address: null,
          status: denied ? "denied" : "unavailable",
        });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  });
}

export function useAutoLocation() {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: -1, location: null });

  useEffect(() => {
    let cancelled = false;
    fetchAutoLocation().then((loc) => {
      if (!cancelled) setResult({ key: attempt, location: loc });
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const loading = result.key !== attempt;
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { loading, location: result.location, retry };
}
