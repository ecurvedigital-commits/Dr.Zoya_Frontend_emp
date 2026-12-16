import axios from "axios";
import { BASE_URL, TIMEOUT } from "./config";
import { clearToken, getToken } from "./token";

const BRANCH_STORAGE_KEY = "dna_emp_branch_id";

export const getSelectedBranchId = () => {
  try {
    return localStorage.getItem(BRANCH_STORAGE_KEY) || "";
  } catch {
    return "";
  }
};

export const setSelectedBranchId = (id) => {
  try {
    if (id) localStorage.setItem(BRANCH_STORAGE_KEY, String(id));
    else localStorage.removeItem(BRANCH_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
};

export const clearSelectedBranchId = () => setSelectedBranchId("");

/** Fired when the server rejects our token, so the app can log out. */
export const AUTH_EXPIRED_EVENT = "dna:auth-expired";

/** Normalised error thrown by every API call. */
export class ApiError extends Error {
  constructor({ status = 0, code = "NETWORK_ERROR", message, details = null }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const api = axios.create({
  baseURL: BASE_URL,
  timeout: TIMEOUT,
  headers: { Accept: "application/json" },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const branchId = getSelectedBranchId();
  if (branchId) config.headers["X-Branch-Id"] = branchId;
  return config;
});

api.interceptors.response.use(
  // Unwrap { success, data } so callers get `data` directly.
  (response) => (response.data && "data" in response.data ? response.data.data : response.data),
  (error) => {
    if (!error.response) {
      const timedOut = error.code === "ECONNABORTED";
      return Promise.reject(
        new ApiError({
          code: timedOut ? "TIMEOUT" : "NETWORK_ERROR",
          message: timedOut
            ? "The server took too long to respond. Please try again."
            : "Cannot reach the server. Check your internet connection and try again.",
        }),
      );
    }

    const { status, data } = error.response;
    const body = data?.error || {};

    if (status === 401 && body.code !== "INVALID_CREDENTIALS") {
      clearToken();
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }

    return Promise.reject(
      new ApiError({
        status,
        code: body.code || `HTTP_${status}`,
        message: body.message || "Something went wrong. Please try again.",
        details: body.details || null,
      }),
    );
  },
);

/** Turns a relative URL from the API (e.g. selfieUrl) into a full URL. */
export function assetUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path, BASE_URL).toString();
}

/** A user-friendly message from any error. */
export function errorMessage(err, fallback = "Something went wrong. Please try again.") {
  return err?.message || fallback;
}

export default api;
