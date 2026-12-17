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
  discrepancies: (params = {}) => api.get("/inventory/discrepancies", { params }),
  reportDiscrepancy: (body) => api.post("/inventory/discrepancies", body),
  createProduct: (body) => api.post("/inventory/products", body),
  products: (params = {}) => api.get("/inventory/products", { params }),
  getProduct: (id) => api.get(`/inventory/products/${id}`),
  updateProduct: (id, body) => api.patch(`/inventory/products/${id}`, body),
  deleteProduct: (id) => api.delete(`/inventory/products/${id}`),
  restoreProduct: (id) => api.patch(`/inventory/products/${id}/restore`),
  adjustStock: (body) => api.post("/inventory/adjust", body),
  createCategory: (body) => api.post("/inventory/categories", body),
  updateCategory: (id, body) => api.patch(`/inventory/categories/${id}`, body),
  purchaseOrders: (params = {}) => api.get("/inventory/purchase-orders", { params }),
  getPurchaseOrder: (id) => api.get(`/inventory/purchase-orders/${id}`),
  goodsReceipts: (params = {}) => api.get("/inventory/goods-receipts", { params }),
  createGoodsReceipt: (body) => api.post("/inventory/goods-receipts", body),
  transferStock: (body) => api.post("/inventory/transfer", body),
  updateBatch: (id, body) => api.patch(`/inventory/batches/${id}`, body),
  updateBatchStatus: (id, body) => api.patch(`/inventory/batches/${id}/status`, body),
  salesConfig: () => api.get("/inventory/sales/config"),
  salesPatients: (q = "") => api.get("/inventory/sales/patients", { params: { q } }),
  createSale: (body) => api.post("/inventory/sales", body),
  updateSaleCustomer: (id, body) => api.patch(`/inventory/sales/${id}/customer`, body),
  mySales: (params = {}) => api.get("/inventory/sales/my", { params }),
};

// ---------- Front-Desk Appointments & Consultations ----------
export const appointmentsApi = {
  config: () => api.get("/appointments/config"),
  patients: (q = "") => api.get("/appointments/patients", { params: { q } }),
  list: (params = {}) => api.get("/appointments", { params }),
  create: (body) => api.post("/appointments", body),
  conflicts: (id, params = {}) => api.get(`/appointments/${id}/conflicts`, { params }),
  confirm: (id, body = {}) => api.post(`/appointments/${id}/confirm`, body),
  collectPayment: (id, body) => api.post(`/appointments/${id}/collect-payment`, body),
  updateStatus: (id, body) => api.patch(`/appointments/${id}/status`, body),
};

export const consultationsApi = {
  config: () => api.get("/consultations/config"),
  list: (params = {}) => api.get("/consultations", { params }),
  create: (body) => api.post("/consultations", body),
  update: (id, body) => api.patch(`/consultations/${id}`, body),
  collectPayment: (id, body) => api.post(`/consultations/${id}/collect-payment`, body),
  updateStatus: (id, body) => api.patch(`/consultations/${id}/status`, body),
};

// ---------- Patients & Phase-Wise Billing ----------
function toPatientPayload(data, imageFile) {
  if (!imageFile) return data;
  const fd = new FormData();
  Object.entries(data).forEach(([k, val]) => {
    if (val === undefined || val === null) return;
    fd.append(k, Array.isArray(val) ? JSON.stringify(val) : String(val));
  });
  fd.append("image", imageFile);
  return fd;
}

export const patientsApi = {
  config: () => api.get("/patients/config"),
  list: (params = {}) => api.get("/patients", { params }),
  get: (id) => api.get(`/patients/${id}`),
  create: (data, imageFile) => api.post("/patients", toPatientPayload(data, imageFile)),
  update: (id, data, imageFile) => api.patch(`/patients/${id}`, toPatientPayload(data, imageFile)),

  listAlertPresets: () => api.get("/patients/alert-presets"),
  createAlertPreset: (label) => api.post("/patients/alert-presets", { label }),
  updateAlertPreset: (id, label) => api.patch(`/patients/alert-presets/${id}`, { label }),

  addNote: (id, body) => api.post(`/patients/${id}/notes`, body),
  addQuestionnaire: (id, body) => api.post(`/patients/${id}/questionnaires`, body),
  addConsent: (id, body) => api.post(`/patients/${id}/consents`, body),
  uploadFile: (id, data, file) => {
    const fd = new FormData();
    Object.entries(data).forEach(([k, val]) => {
      if (val !== undefined && val !== null) fd.append(k, String(val));
    });
    fd.append("file", file);
    return api.post(`/patients/${id}/files`, fd);
  },
  linkFamily: (id, body) => api.post(`/patients/${id}/family`, body),
  unlinkFamily: (id, linkId) => api.delete(`/patients/${id}/family/${linkId}`),

  createInvoice: (patientId, body) => api.post(`/patients/${patientId}/invoices`, body),
  acceptPayment: (invoiceId, body) => api.post(`/patients/invoices/${invoiceId}/payments`, body),
};
