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

function dataUrlToBlob(dataUrl) {
  const [header, b64] = String(dataUrl || "").split(",");
  if (!b64) throw new Error("Captured selfie is empty. Please retake the photo.");
  const mimeMatch = /^data:([^;]+);base64$/i.exec(header || "");
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function buildPunchForm(dataUrl, location) {
  const blob = dataUrlToBlob(dataUrl);
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  const form = new FormData();
  form.append("selfie", blob, `selfie.${ext}`);
  if (location) {
    if (location.lat != null && location.lng != null) {
      form.append("lat", String(location.lat));
      form.append("lng", String(location.lng));
    }
    if (location.accuracy != null) form.append("accuracy", String(location.accuracy));
    if (location.address) form.append("locationAddress", String(location.address));
    if (location.status) form.append("locationStatus", String(location.status));
  }
  return form;
}

// ---------- Attendance ----------
export const attendanceApi = {
  today: () => api.get("/attendance/today"),

  /** dataUrl = captured selfie, location = { lat, lng, accuracy, address, status }. */
  punchIn: (dataUrl, location) => api.post("/attendance/punch-in", buildPunchForm(dataUrl, location)),

  /** dataUrl = captured selfie, location = { lat, lng, accuracy, address, status }. */
  punchOut: (dataUrl, location) => api.post("/attendance/punch-out", buildPunchForm(dataUrl, location)),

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
  history: (months = 12) => api.get("/salary/history", { params: { months } }),
  payslips: (months = 24) => api.get("/salary/payslips", { params: { months } }),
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
  updateInvoice: (invoiceId, body) => api.patch(`/patients/invoices/${invoiceId}`, body),
  acceptPayment: (invoiceId, body) => api.post(`/patients/invoices/${invoiceId}/payments`, body),
};

// ---------- Staff Tasks ----------
export const tasksApi = {
  my: (params = {}) => api.get("/tasks/my", { params }),
  submit: (id, { checklist = [], note = "", photoDataUrl = "", location = null }) => {
    const form = new FormData();
    form.append("checklist", JSON.stringify(checklist));
    form.append("note", note || "");
    form.append("captureMode", photoDataUrl ? "live_camera" : "none");
    if (photoDataUrl) {
      const blob = dataUrlToBlob(photoDataUrl);
      const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
      form.append("photo", blob, `task-proof.${ext}`);
    }
    if (location) {
      if (location.lat != null && location.lng != null) {
        form.append("lat", String(location.lat));
        form.append("lng", String(location.lng));
      }
      if (location.accuracy != null) form.append("accuracy", String(location.accuracy));
      if (location.address) form.append("locationAddress", String(location.address));
      if (location.status) form.append("locationStatus", String(location.status));
    }
    return api.post(`/tasks/my/${id}/submit`, form);
  },
};

// ---------- Employee Expense Claims ----------
export const expenseClaimsApi = {
  my: () => api.get("/expense-claims/my"),
  submit: ({ title, category, amount, expenseDate, notes, branchId, paymentSource, clinicPaymentMethod, receiptFile }) => {
    const fd = new FormData();
    fd.append("title", title);
    fd.append("category", category);
    fd.append("amount", String(amount));
    if (expenseDate) fd.append("expenseDate", expenseDate);
    if (notes) fd.append("notes", notes);
    if (branchId) fd.append("branchId", branchId);
    if (paymentSource) fd.append("paymentSource", paymentSource);
    if (clinicPaymentMethod) fd.append("clinicPaymentMethod", clinicPaymentMethod);
    if (receiptFile) fd.append("receipt", receiptFile);
    return api.post("/expense-claims/my", fd);
  },
  updatePending: (id, { title, category, amount, expenseDate, notes, paymentSource, clinicPaymentMethod, removeReceipt, receiptFile }) => {
    const fd = new FormData();
    if (title !== undefined) fd.append("title", title);
    if (category !== undefined) fd.append("category", category);
    if (amount !== undefined) fd.append("amount", String(amount));
    if (expenseDate !== undefined) fd.append("expenseDate", expenseDate);
    if (notes !== undefined) fd.append("notes", notes);
    if (paymentSource !== undefined) fd.append("paymentSource", paymentSource);
    if (clinicPaymentMethod !== undefined) fd.append("clinicPaymentMethod", clinicPaymentMethod);
    if (removeReceipt) fd.append("removeReceipt", "true");
    if (receiptFile) fd.append("receipt", receiptFile);
    return api.patch(`/expense-claims/my/${id}`, fd);
  },
  removePending: (id) => api.delete(`/expense-claims/my/${id}`),
};

// ---------- Employee Leave Requests ----------
export const leavesApi = {
  my: () => api.get("/leaves/my"),
  apply: (body) => api.post("/leaves/my", body),
  cancel: (id) => api.post(`/leaves/my/${id}/cancel`),
};
