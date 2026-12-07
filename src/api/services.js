// Every employee-side endpoint of the DNA Clinic API (reference v2.0).
// Each function resolves with the response's `data` object, or throws ApiError.
import api from "./axios";

// ---------- Setup & auth ----------
export const healthApi = {
  check: () => api.get("/health"),
};

export const authApi = {
  login: ({ loginId, password, remember }) =>
    api.post("/auth/login", { loginId, password, remember }), // { token, expiresAt, user }
  me: () => api.get("/auth/me"), // { user }
  logout: () => api.post("/auth/logout"),
};

export const settingsApi = {
  shift: () => api.get("/settings/shift"),
};

// ---------- Attendance ----------
export const attendanceApi = {
  today: () => api.get("/attendance/today"),

  /** dataUrl = the captured selfie (data:image/jpeg;base64,...). */
  punchIn: async (dataUrl) => {
    const blob = await (await fetch(dataUrl)).blob();
    const form = new FormData();
    form.append("selfie", blob, "selfie.jpg");
    return api.post("/attendance/punch-in", form); // { record }
  },

  punchOut: () => api.post("/attendance/punch-out"), // { record }

  /** month is 1-12. */
  month: (year, month) => api.get("/attendance/month", { params: { year, month } }),
  day: (date) => api.get(`/attendance/day/${date}`),
  recent: (limit = 5) => api.get("/attendance/recent", { params: { limit } }),
};

// ---------- Dashboard & salary ----------
export const dashboardApi = {
  get: () => api.get("/dashboard"),
};

export const salaryApi = {
  /** month is 1-12. */
  month: (year, month) => api.get("/salary/month", { params: { year, month } }),
  history: (months = 12) => api.get("/salary/history", { months }),
};

// ---------- Inventory (Clinic Staff View & Consumption) ----------
export const inventoryApi = {
  locations: () => api.get("/inventory/locations"),
  categories: () => api.get("/inventory/categories"),
  stock: (params = {}) => api.get("/inventory/stock", { params }),
  batches: (params = {}) => api.get("/inventory/batches", { params }),
  expiryAlerts: (params = {}) => api.get("/inventory/expiry-alerts", { params }),
  transactions: (params = {}) => api.get("/inventory/transactions", { params }),
  consume: (body) => api.post("/inventory/consume", body),
};
