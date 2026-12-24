import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "../api/axios";
import { salaryApi } from "../api/services";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";
import { MONTHS, formatMoney } from "../utils/attendance";
import { exportPayslipPdf, printPayslip } from "../utils/payslipPdf";

const METHOD_LABEL = {
  bank_transfer: "Bank Transfer",
  upi: "UPI",
  cash: "Cash",
  cheque: "Cheque",
};

function fmtDate(d) {
  if (!d) return "—";
  const parsed = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return String(d);
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Payslips() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [selectedSlip, setSelectedSlip] = useState(null);

  const reload = useCallback(() => {
    setError("");
    setLoading(true);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    salaryApi
      .payslips(24)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load your payslips."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const clinicName = data?.clinicName || "DNA Skin & Dental Clinic";
  const items = data?.items || [];
  const paidSlips = items.filter((s) => s.status === "paid");
  const totalPaid = paidSlips.reduce((sum, s) => sum + Number(s.paidAmount || 0), 0);
  const latestPaid = paidSlips[0] || null;
  const pendingCount = items.filter((s) => s.status !== "paid").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">My Salary Payslips</h2>
          <p className="text-xs text-slate-500">
            Official payslips are automatically generated as soon as Admin records your monthly salary payout.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <Icon name="refresh" className="h-4 w-4" /> Refresh
        </button>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Paid Payslips</p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums">{paidSlips.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Paid Received</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">{formatMoney(totalPaid)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Latest Paid Salary</p>
          <p className="mt-1.5 text-2xl font-extrabold text-indigo-700 tabular-nums">
            {latestPaid ? formatMoney(latestPaid.paidAmount) : "—"}
          </p>
          {latestPaid && (
            <p className="text-[11px] text-slate-500">
              {MONTHS[latestPaid.month - 1]} {latestPaid.year}
            </p>
          )}
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Awaiting Payout</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-700 tabular-nums">{pendingCount}</p>
        </div>
      </div>

      {loading && !data ? (
        <div className="card py-12"><Spinner label="Loading your payslips…" /></div>
      ) : error ? (
        <div className="card"><ErrorState message={error} onRetry={reload} /></div>
      ) : items.length === 0 ? (
        <div className="card p-10 text-center">
          <Icon name="fileText" className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-extrabold text-slate-900">No payslips yet</h3>
          <p className="mt-1 text-xs text-slate-500">Monthly payslips will appear here.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((slip) => {
            const isPaid = slip.status === "paid";
            const amountToShow = isPaid ? slip.paidAmount : slip.netPayable;

            return (
              <article
                key={`${slip.year}-${slip.month}`}
                className={`card p-5 space-y-4 ${isPaid ? "ring-1 ring-emerald-200" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-extrabold text-slate-900">
                        {MONTHS[slip.month - 1]} {slip.year}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ring-1 ${
                          isPaid
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : slip.status === "pending_payout"
                              ? "bg-amber-50 text-amber-700 ring-amber-200"
                              : "bg-sky-50 text-sky-700 ring-sky-200"
                        }`}
                      >
                        {isPaid ? "PAID" : slip.status === "pending_payout" ? "Awaiting Payout" : "Running Month"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {slip.slipNumber ? `Slip # ${slip.slipNumber} · ` : ""}
                      {slip.paidDays} / {slip.daysInMonth} paid days
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      {isPaid ? "Net Paid" : "Net Payable"}
                    </p>
                    <p className={`text-xl font-extrabold tabular-nums ${isPaid ? "text-emerald-700" : "text-slate-900"}`}>
                      {formatMoney(amountToShow)}
                    </p>
                  </div>
                </div>

                {isPaid && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900">
                    Paid via <b>{METHOD_LABEL[slip.paymentMethod] || slip.paymentMethod}</b> on{" "}
                    <b>{fmtDate(slip.paidDate)}</b>
                    {slip.paymentReference ? ` · Ref: ${slip.paymentReference}` : ""}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Earned</span>
                    <b className="tabular-nums text-slate-800">{formatMoney(slip.earned)}</b>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Expenses (+)</span>
                    <b className="tabular-nums text-amber-700">{formatMoney(slip.reimbursements || 0)}</b>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {slip.bonus > 0 ? "Bonus (+)" : slip.advanceDeduction > 0 ? "Advance (-)" : "Deduction"}
                    </span>
                    <b className="tabular-nums text-slate-700">
                      {slip.bonus > 0
                        ? `+${formatMoney(slip.bonus)}`
                        : slip.advanceDeduction > 0
                          ? `-${formatMoney(slip.advanceDeduction)}`
                          : formatMoney(slip.deduction || 0)}
                    </b>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedSlip(slip)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Icon name="eye" className="h-3.5 w-3.5" /> View Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPayslipPdf(slip, clinicName)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Icon name="download" className="h-3.5 w-3.5" /> PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => printPayslip(slip, clinicName)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Icon name="printer" className="h-3.5 w-3.5" /> Print
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Digital Slip View Modal */}
      <Modal open={Boolean(selectedSlip)} onClose={() => setSelectedSlip(null)} maxWidth="max-w-2xl" label="Salary Slip">
        {selectedSlip && (
          <div className="max-h-[90vh] overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">{clinicName}</p>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Salary Slip · {MONTHS[selectedSlip.month - 1]} {selectedSlip.year}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedSlip.employee?.name} ({selectedSlip.employee?.employeeId}) ·{" "}
                  {selectedSlip.slipNumber || "Provisional Estimate"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlip(null)}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>

            {selectedSlip.status === "paid" ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                <b>Salary Paid:</b> {formatMoney(selectedSlip.paidAmount)} via{" "}
                <b>{METHOD_LABEL[selectedSlip.paymentMethod] || selectedSlip.paymentMethod}</b> on{" "}
                <b>{fmtDate(selectedSlip.paidDate)}</b>
                {selectedSlip.paymentReference ? ` · UTR/Ref: ${selectedSlip.paymentReference}` : ""}
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                Payout pending from Admin — showing calculated salary figures.
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 text-sm">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-600">Base Monthly Salary ({selectedSlip.paidDays}/{selectedSlip.daysInMonth} paid days)</span>
                <b className="tabular-nums">{formatMoney(selectedSlip.earned)}</b>
              </div>
              {selectedSlip.reimbursements > 0 && (
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-600">Approved Expense Reimbursements</span>
                  <b className="tabular-nums text-amber-700">+{formatMoney(selectedSlip.reimbursements)}</b>
                </div>
              )}
              {selectedSlip.bonus > 0 && (
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-600">Bonus {selectedSlip.bonusNote ? `(${selectedSlip.bonusNote})` : ""}</span>
                  <b className="tabular-nums text-emerald-700">+{formatMoney(selectedSlip.bonus)}</b>
                </div>
              )}
              {selectedSlip.advanceDeduction > 0 && (
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-600">Advance Deduction {selectedSlip.advanceNote ? `(${selectedSlip.advanceNote})` : ""}</span>
                  <b className="tabular-nums text-rose-700">-{formatMoney(selectedSlip.advanceDeduction)}</b>
                </div>
              )}
              <div className="flex justify-between bg-emerald-50/60 px-4 py-3 font-extrabold text-emerald-800">
                <span>{selectedSlip.status === "paid" ? "NET SALARY PAID" : "NET PAYABLE"}</span>
                <span className="tabular-nums">
                  {formatMoney(selectedSlip.status === "paid" ? selectedSlip.paidAmount : selectedSlip.netPayable)}
                </span>
              </div>
            </div>

            {(selectedSlip.reimbursementItems || []).length > 0 && (
              <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                <p className="font-bold text-slate-700">Included Expense Claims:</p>
                {selectedSlip.reimbursementItems.map((r) => (
                  <p key={r.id} className="text-slate-600">
                    • {r.claimNumber} — {r.title} ({r.expenseDate}): <b>{formatMoney(r.amount)}</b>
                  </p>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => exportPayslipPdf(selectedSlip, clinicName)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <Icon name="download" className="h-4 w-4" /> Download PDF
              </button>
              <button
                type="button"
                onClick={() => printPayslip(selectedSlip, clinicName)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Icon name="printer" className="h-4 w-4" /> Print
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
