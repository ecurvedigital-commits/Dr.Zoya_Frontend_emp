import { useCallback, useEffect, useState } from "react";
import { BASE_URL } from "../api/config";
import { errorMessage } from "../api/axios";
import { expenseClaimsApi } from "../api/services";
import { useApp } from "../context/appContext";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";
import { formatMoney } from "../utils/attendance";

const API_ORIGIN = BASE_URL.replace(/\/api\/v\d+\/?$/, "");
const receiptHref = (rel) => (!rel ? "" : rel.startsWith("http") ? rel : `${API_ORIGIN}${rel}`);

const STATUS_BADGE = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  approved_salary: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  paid_direct: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
};

const STATUS_LABEL = {
  pending: "Pending Admin Approval",
  approved_salary: "Added to Salary",
  paid_direct: "Paid Directly",
  rejected: "Rejected",
};

const DEFAULT_CATEGORIES = [
  "Stationery & Supplies",
  "Equipment & Maintenance",
  "Housekeeping",
  "Staff Welfare",
  "Electricity & Utilities",
  "Marketing",
  "Lab & Doctor Fees",
  "Rent",
  "Miscellaneous",
];

function todayKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${m.year}-${m.month}-${m.day}`;
}

export default function Expenses() {
  const { activeBranchId } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [previewClaim, setPreviewClaim] = useState(null);
  const [busyId, setBusyId] = useState("");

  const reload = useCallback(() => {
    setError("");
    setLoading(true);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    expenseClaimsApi
      .my()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load expense claims."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const handleWithdraw = async (c) => {
    if (!window.confirm(`Withdraw pending expense claim ${c.claimNumber}?`)) return;
    setBusyId(c.id);
    try {
      await expenseClaimsApi.removePending(c.id);
      reload();
    } catch (err) {
      window.alert(errorMessage(err, "Could not withdraw claim."));
    } finally {
      setBusyId("");
    }
  };

  const summary = data?.summary || { pending: 0, approvedSalary: 0, paidDirect: 0, rejected: 0, totalPendingAmount: 0 };
  const categories = data?.categories?.length ? data.categories : DEFAULT_CATEGORIES;
  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">My Expenses &amp; Reimbursements</h2>
          <p className="text-xs text-slate-500">
            Submit out-of-pocket clinic expenses for Admin approval (paid via Monthly Salary or Direct Cash/UPI).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-md shadow-indigo-500/25 hover:from-indigo-700 hover:to-violet-700"
        >
          <Icon name="plus" className="h-4 w-4" /> Submit Expense Claim
        </button>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pending Claims</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-700 tabular-nums">{summary.pending}</p>
          <p className="text-[11px] text-slate-500">{formatMoney(summary.totalPendingAmount)} awaiting approval</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Added to Salary</p>
          <p className="mt-1.5 text-2xl font-extrabold text-indigo-700 tabular-nums">{summary.approvedSalary}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Paid Directly</p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums">{summary.paidDirect}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Rejected</p>
          <p className="mt-1.5 text-2xl font-extrabold text-rose-700 tabular-nums">{summary.rejected}</p>
        </div>
      </div>

      {loading && !data ? (
        <div className="card py-12"><Spinner label="Loading your expenses…" /></div>
      ) : error ? (
        <div className="card"><ErrorState message={error} onRetry={reload} /></div>
      ) : items.length === 0 ? (
        <div className="card p-10 text-center">
          <Icon name="wallet" className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-extrabold text-slate-900">No expense claims yet</h3>
          <p className="mt-1 text-xs text-slate-500">Click Submit Expense Claim whenever you pay for a clinic expense.</p>
        </div>
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3">Claim #</th>
                  <th className="px-4 py-3">Expense Details</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Receipt</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-mono font-extrabold text-indigo-700">{c.claimNumber}</p>
                      <p className="text-slate-400">{c.expenseDate}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-800">{c.title}</p>
                      <p className="text-xs text-slate-500">
                        {c.category} {c.branch?.name ? `· ${c.branch.name}` : ""}
                        {c.notes ? ` · ${c.notes}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-extrabold tabular-nums text-slate-900">{formatMoney(c.amount)}</td>
                    <td className="px-4 py-3.5 text-xs">
                      {c.receiptUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewClaim(c)}
                          className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                        >
                          View Bill
                        </button>
                      ) : (
                        <span className="text-slate-400">Optional (None)</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ring-1 ${STATUS_BADGE[c.status] || STATUS_BADGE.pending}`}>
                        {STATUS_LABEL[c.status] || c.status}
                      </span>
                      {c.status === "approved_salary" && (
                        <p className="mt-1 text-[11px] font-semibold text-indigo-700">
                          Payroll {c.payrollYear}-{String(c.payrollMonth).padStart(2, "0")}
                        </p>
                      )}
                      {c.status === "paid_direct" && (
                        <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                          {(c.directPaymentMethod || "cash").toUpperCase()} · {c.directPaidDate}
                        </p>
                      )}
                      {c.status === "rejected" && c.reviewNote && (
                        <p className="mt-1 text-[11px] text-rose-600">{c.reviewNote}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {c.status === "pending" ? (
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleWithdraw(c)}
                          className="cursor-pointer rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          Withdraw
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">{c.reviewedByName || "Reviewed"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Submit Claim Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="max-w-lg" label="Submit Expense Claim">
        {modalOpen && (
          <SubmitClaimModalBody
            categories={categories}
            branchId={activeBranchId}
            onClose={() => setModalOpen(false)}
            onSaved={() => {
              setModalOpen(false);
              reload();
            }}
          />
        )}
      </Modal>

      {/* Receipt Preview Modal */}
      <Modal open={Boolean(previewClaim)} onClose={() => setPreviewClaim(null)} maxWidth="max-w-xl" label="Receipt Preview">
        {previewClaim && (
          <div className="rounded-[28px] bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {previewClaim.claimNumber} · {previewClaim.title}
                </h3>
                <p className="text-xs text-slate-500">{formatMoney(previewClaim.amount)} · {previewClaim.expenseDate}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewClaim(null)}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>
            {previewClaim.receiptMimeType === "application/pdf" ? (
              <a
                href={receiptHref(previewClaim.receiptUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
              >
                Open PDF Bill
              </a>
            ) : (
              <img
                src={receiptHref(previewClaim.receiptUrl)}
                alt="Bill receipt"
                className="max-h-[65vh] w-full rounded-2xl border border-slate-200 object-contain bg-slate-950"
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function SubmitClaimModalBody({ categories, branchId, onClose, onSaved }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(categories[0] || "Stationery & Supplies");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(() => todayKey());
  const [notes, setNotes] = useState("");
  const [receiptFile, setReceiptFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!title.trim()) return setError("Expense title is required.");
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return setError("Enter a valid amount greater than ₹0.");
    setSaving(true);
    try {
      await expenseClaimsApi.submit({
        title: title.trim(),
        category,
        amount: amt,
        expenseDate,
        notes: notes.trim(),
        branchId,
        receiptFile,
      });
      await onSaved();
    } catch (err) {
      setError(errorMessage(err, "Could not submit expense claim."));
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[28px] bg-white shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Submit Expense Claim</h3>
          <p className="text-xs text-slate-500">Sent to Admin for salary addition or direct settlement</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
        >
          <Icon name="x" className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
        {error && (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">{error}</p>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">Expense Title *</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Clinic Tea/Water, Courier Charges, Register Purchase"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
            required
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Amount (₹) *</label>
            <input
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 350"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Expense Date *</label>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">Notes / Details (optional)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional description or vendor details..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
          />
        </div>

        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
          <label className="block text-xs font-bold text-slate-700">
            Bill / Receipt Photo or PDF <span className="font-normal text-slate-400">(Optional)</span>
          </label>
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
            className="mt-2 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:font-bold file:text-indigo-700 hover:file:bg-indigo-100"
          />
          {receiptFile && (
            <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">Selected: {receiptFile.name}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Icon name="check" className="h-4 w-4" /> {saving ? "Submitting…" : "Submit Claim"}
          </button>
        </div>
      </form>
    </div>
  );
}
