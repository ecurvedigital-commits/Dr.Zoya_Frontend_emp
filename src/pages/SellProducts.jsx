import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { inventoryApi } from "../api/services";
import { errorMessage } from "../api/axios";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import PatientAutoSuggestInputs from "../components/PatientAutoSuggestInputs";
import { ErrorState, Spinner } from "../components/Loader";
import { formatMoney, formatTime } from "../utils/attendance";
import { exportSaleReceiptPdf } from "../utils/salePdf";
import { printSaleReceipt } from "../utils/salePrint";
import WhatsAppReceiptModal from "../components/WhatsAppReceiptModal";
import { buildSaleWhatsAppMessage } from "../utils/whatsapp";

const PAYMENT_METHODS = [
  { key: "upi_qr", label: "UPI / QR" },
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
  { key: "split", label: "Split Pay" },
];

const PAY_LABEL = { upi_qr: "UPI / QR", cash: "Cash", card: "Card", split: "Split Pay" };

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
const isDiscreteUnit = (unit) => ["tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules"].includes(String(unit || "").trim().toLowerCase());

function ReceiptModal({ sale, onClose, onCustomerSaved, onWhatsApp }) {
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [cName, setCName] = useState(() => sale?.patientName || "");
  const [cPhone, setCPhone] = useState(() => sale?.patientPhone || "");
  const [cPatId, setCPatId] = useState(() => sale?.patientId || null);
  const [cPatCode, setCPatCode] = useState(() => sale?.patientCode || null);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [custErr, setCustErr] = useState("");
  const [printingReceipt, setPrintingReceipt] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  if (!sale) return null;
  const split = sale.paymentSplit || {};

  const saveCustomer = async (e) => {
    e.preventDefault();
    setSavingCustomer(true);
    setCustErr("");
    try {
      const res = await inventoryApi.updateSaleCustomer(sale.id, {
        patientId: cPatId || null,
        patientCode: cPatCode || null,
        patientName: cName.trim() || null,
        patientPhone: cPhone.trim() || null,
      });
      onCustomerSaved?.(res.sale);
      setEditingCustomer(false);
    } catch (err) {
      setCustErr(errorMessage(err, "Could not update patient details."));
    } finally {
      setSavingCustomer(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Sale Receipt">
      <div className="max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 bg-emerald-50/70 px-6 py-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">Sale Receipt</p>
            <h3 className="mt-0.5 font-mono text-xl font-extrabold text-slate-900">{sale.saleNumber}</h3>
            <p className="text-xs text-slate-500">
              Payment: {PAY_LABEL[sale.paymentMethod] || sale.paymentMethod}
              {sale.paymentMethod === "split" && (
                <>
                  {" ("}
                  {[
                    Number(split.cash) > 0 && `Cash ${formatMoney(split.cash)}`,
                    Number(split.upi_qr) > 0 && `UPI ${formatMoney(split.upi_qr)}`,
                    Number(split.card) > 0 && `Card ${formatMoney(split.card)}`,
                  ]
                    .filter(Boolean)
                    .join(" + ")}
                  {")"}
                </>
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 p-6">
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
            {!editingCustomer ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Patient / Customer</p>
                  <p className="text-sm font-bold text-slate-800">{sale.patientName || "Walk-in Customer"}</p>
                  {sale.patientPhone && <p className="text-xs text-slate-500">{sale.patientPhone}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCName(sale.patientName || "");
                    setCPhone(sale.patientPhone || "");
                    setCPatId(sale.patientId || null);
                    setCPatCode(sale.patientCode || null);
                    setEditingCustomer(true);
                  }}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                >
                  {sale.patientName ? "Edit Patient" : "+ Add Patient Info"}
                </button>
              </div>
            ) : (
              <form onSubmit={saveCustomer} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-slate-700">Update Patient Name &amp; Phone</p>
                  <button
                    type="button"
                    onClick={() => setEditingCustomer(false)}
                    className="cursor-pointer text-xs font-semibold text-slate-400 hover:text-slate-600"
                  >
                    Cancel
                  </button>
                </div>
                {custErr && <p className="text-xs font-semibold text-rose-600">{custErr}</p>}
                <PatientAutoSuggestInputs
                  compact
                  patientName={cName}
                  patientPhone={cPhone}
                  patientCode={cPatCode}
                  fetchSuggestions={(term) => inventoryApi.salesPatients(term)}
                  onChange={({ patientName: n, patientPhone: p, patientId: pid, patientCode: pcode }) => {
                    setCName(n);
                    setCPhone(p);
                    setCPatId(pid);
                    setCPatCode(pcode);
                  }}
                />
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="cursor-pointer rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingCustomer ? "Saving…" : "Save Patient Details"}
                </button>
              </form>
            )}
          </div>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
            {sale.items.map((it) => (
              <div key={it.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <p className="font-bold text-slate-800">{it.productName}</p>
                  <p className="text-xs text-slate-400">{it.quantity} {it.unit} × {formatMoney(it.unitPrice)}</p>
                </div>
                <span className="font-extrabold tabular-nums text-slate-900">{formatMoney(it.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1 rounded-2xl bg-slate-50 p-4 text-sm">
            <div className="flex justify-between text-slate-600"><span>Subtotal (MRP)</span><span className="font-bold">{formatMoney(sale.subtotal)}</span></div>
            {sale.discountAmount > 0 && (
              <div className="flex justify-between text-amber-700"><span>Discount ({sale.discountPercent}%)</span><span className="font-bold">-{formatMoney(sale.discountAmount)}</span></div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
              <span>Total Paid</span>
              <span className="text-emerald-700">{formatMoney(sale.grandTotal)}</span>
            </div>
            <p className="text-right text-[11px] text-slate-400">
              Inclusive of all taxes{sale.taxTotal > 0 ? ` (incl. GST ${formatMoney(sale.taxTotal)})` : ""}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={async () => {
                setDownloadingPdf(true);
                try {
                  await exportSaleReceiptPdf(sale);
                } finally {
                  setDownloadingPdf(false);
                }
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Icon name="download" className="h-4 w-4" />
              {downloadingPdf ? "PDF…" : "PDF"}
            </button>
            <button
              type="button"
              disabled={printingReceipt}
              onClick={async () => {
                setPrintingReceipt(true);
                try {
                  await printSaleReceipt(sale);
                } finally {
                  setPrintingReceipt(false);
                }
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-indigo-200 bg-indigo-50 py-3 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              <Icon name="printer" className="h-4 w-4" />
              {printingReceipt ? "Print…" : "Print"}
            </button>
            <button
              type="button"
              onClick={() => onWhatsApp?.(sale)}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 py-3 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
            >
              <Icon name="whatsapp" className="h-4 w-4" />
              WhatsApp
            </button>
            <button type="button" onClick={onClose} className="cursor-pointer rounded-2xl bg-indigo-600 py-3 text-xs font-bold text-white hover:bg-indigo-700">
              Done
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default function SellProducts() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Cart & checkout state
  const [cart, setCart] = useState([]); // [{ product, quantity }]
  const [locationId, setLocationId] = useState("");
  const [patientId, setPatientId] = useState(null);
  const [patientCode, setPatientCode] = useState(null);
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [discountValue, setDiscountValue] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("upi_qr");
  const [splitCash, setSplitCash] = useState("");
  const [splitUpi, setSplitUpi] = useState("");
  const [splitCard, setSplitCard] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [submitErr, setSubmitErr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState(null);
  const [waSale, setWaSale] = useState(null);
  const [idemKey, setIdemKey] = useState(() =>
    crypto.randomUUID ? `sale-${crypto.randomUUID()}` : `sale-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);

  const load = useCallback(async () => {
    const [cfg, stock, cats, locs, mySales] = await Promise.all([
      inventoryApi.salesConfig(),
      inventoryApi.stock({ q: query || undefined, category: category || undefined, limit: 150 }),
      inventoryApi.categories(),
      inventoryApi.locations(),
      inventoryApi.mySales({ limit: 10 }),
    ]);
    return {
      config: cfg,
      products: stock.items || [],
      categories: cats.items || [],
      locations: locs.items || [],
      mySales: mySales.items || [],
    };
  }, [query, category]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setLocationId((prev) => prev || res.locations.find((l) => l.isDefault)?.id || res.locations[0]?.id || "");
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load sales workspace."));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [load, reloadKey]);

  const config = data?.config;
  const maxDisc = config?.allowDiscount ? Number(config.maxDiscountPercent || 0) : 0;

  const totals = useMemo(() => {
    const lines = cart.map(({ product, quantity }) => ({
      product,
      quantity,
      lineSub: round2(quantity * Number(product.sellingPrice || 0)),
    }));
    const subtotal = round2(lines.reduce((sum, l) => sum + l.lineSub, 0));
    const maxAllowedAmt = round2((subtotal * maxDisc) / 100);
    const rawVal = maxDisc > 0 ? Math.max(0, Number(discountValue || 0) || 0) : 0;
    const rawAmt =
      discountType === "amount"
        ? round2(Math.min(subtotal, rawVal))
        : round2((subtotal * Math.min(100, rawVal)) / 100);
    const discountAmount = Math.min(rawAmt, maxAllowedAmt);
    const discPct = subtotal > 0 ? round2((discountAmount / subtotal) * 100) : discountType === "percent" ? Math.min(maxDisc, rawVal) : 0;
    const grandTotal = round2(Math.max(0, subtotal - discountAmount));
    const factor = subtotal > 0 ? grandTotal / subtotal : 1;
    const taxTotal = round2(
      lines.reduce((sum, l) => {
        const tp = Number(l.product.taxPercent || 0);
        const net = round2(l.lineSub * factor);
        return sum + (tp > 0 ? round2(net - net / (1 + tp / 100)) : 0);
      }, 0),
    );
    return { subtotal, maxAllowedAmt, rawAmt, discPct, discountAmount, taxTotal, grandTotal };
  }, [cart, discountType, discountValue, maxDisc]);

  const splitCashNum = totals.grandTotal > 0 ? round2(Math.max(0, Number(splitCash || 0) || 0)) : 0;
  const splitUpiNum = totals.grandTotal > 0 ? round2(Math.max(0, Number(splitUpi || 0) || 0)) : 0;
  const splitCardNum = totals.grandTotal > 0 ? round2(Math.max(0, Number(splitCard || 0) || 0)) : 0;
  const splitAssignedTotal = round2(splitCashNum + splitUpiNum + splitCardNum);
  const splitRemaining = round2(totals.grandTotal - splitAssignedTotal);
  const isSplitMatched =
    paymentMethod !== "split" || (totals.grandTotal > 0 && Math.abs(splitRemaining) <= 0.01);
  const upiDueAmount = !(totals.grandTotal > 0)
    ? 0
    : paymentMethod === "upi_qr"
      ? totals.grandTotal
      : paymentMethod === "split" && isSplitMatched && splitUpiNum > 0
        ? splitUpiNum
        : 0;

  // Dynamic UPI QR generation whenever amount or payment method changes
  useEffect(() => {
    if (!(upiDueAmount > 0) || !config?.upiConfigured) {
      return;
    }
    let cancelled = false;
    const uri = `upi://pay?${new URLSearchParams({
      pa: config.upiId,
      pn: config.upiMerchantName || "Clinic",
      am: upiDueAmount.toFixed(2),
      cu: "INR",
      tn: patientName.trim() ? `Sale - ${patientName.trim()}` : "Clinic Product Sale",
    }).toString()}`;
    QRCode.toDataURL(uri, { width: 220, margin: 1 })
      .then((u) => {
        if (!cancelled) setQrDataUrl(u);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [upiDueAmount, config?.upiConfigured, config?.upiId, config?.upiMerchantName, patientName]);

  const addToCart = (product) => {
    const maxAvail = product.sellableStock ?? product.currentStock ?? 0;
    if (maxAvail <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.product.id === product.id);
      if (idx >= 0) {
        const nextQty = prev[idx].quantity + 1;
        if (nextQty > maxAvail) return prev;
        return prev.map((x, i) => (i === idx ? { ...x, quantity: nextQty } : x));
      }
      return [...prev, { product, quantity: 1 }];
    });
    setSubmitErr("");
  };

  const setCartQty = (productId, qty) => {
    const current = cart.find((item) => item.product.id === productId);
    const discrete = isDiscreteUnit(current?.product.unit);
    const rawValue = Number(qty);
    const val = discrete && Number.isFinite(rawValue) ? Math.floor(rawValue) : rawValue;
    if (Number.isNaN(val) || val <= 0) {
      setCart((prev) => prev.filter((x) => x.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((x) => {
        const stock = x.product.sellableStock ?? x.product.currentStock ?? 0;
        const maxAvail = isDiscreteUnit(x.product.unit) ? Math.floor(stock) : stock;
        return x.product.id === productId ? { ...x, quantity: Math.min(val, maxAvail) } : x;
      }),
    );
  };

  const submitSale = async (e) => {
    e.preventDefault();
    if (!cart.length) return setSubmitErr("Add at least one product to sell.");
    const reqVal = Number(discountValue || 0);
    if (reqVal < 0 || totals.rawAmt > totals.maxAllowedAmt + 0.01) {
      return setSubmitErr(
        maxDisc === 0
          ? "Discounts are disabled by the admin."
          : `Discount cannot exceed ${maxDisc}% (max ${formatMoney(totals.maxAllowedAmt)}).`,
      );
    }
    if (paymentMethod === "upi_qr" && !config?.upiConfigured) {
      return setSubmitErr("Clinic UPI ID is not configured in Admin Settings. Choose Cash/Card or ask Admin.");
    }
    if (paymentMethod === "split") {
      if (Math.abs(splitAssignedTotal - totals.grandTotal) > 0.01) {
        return setSubmitErr(
          `Split amounts (${formatMoney(splitAssignedTotal)}) must match Payable Total (${formatMoney(totals.grandTotal)}).`,
        );
      }
      if (splitUpiNum > 0 && !config?.upiConfigured) {
        return setSubmitErr("Clinic UPI ID is not configured for the UPI split portion.");
      }
    }

    setSubmitting(true);
    setSubmitErr("");
    try {
      const res = await inventoryApi.createSale({
        locationId: locationId || undefined,
        patientId: patientId || undefined,
        patientCode: patientCode || undefined,
        patientName: patientName.trim() || undefined,
        patientPhone: patientPhone.trim() || undefined,
        paymentMethod,
        ...(paymentMethod === "split"
          ? { paymentSplit: { cash: splitCashNum, upi_qr: splitUpiNum, card: splitCardNum } }
          : {}),
        paymentReference: paymentReference.trim() || undefined,
        discountType,
        discountValue: maxDisc > 0 ? reqVal : 0,
        discountPercent: totals.discPct,
        discountAmount: totals.discountAmount,
        notes: notes.trim() || undefined,
        idempotencyKey: idemKey,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      });
      setCompletedSale(res.sale);
      setCart([]);
      setPatientId(null);
      setPatientCode(null);
      setPatientName("");
      setPatientPhone("");
      setDiscountValue("0");
      setSplitCash("");
      setSplitUpi("");
      setSplitCard("");
      setPaymentReference("");
      setNotes("");
      setIdemKey(crypto.randomUUID ? `sale-${crypto.randomUUID()}` : `sale-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setSubmitErr(errorMessage(err, "Failed to record product sale."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) return <Spinner label="Loading Product Sale POS…" />;
  if (error && !data) return <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;

  return (
    <div className="space-y-6">
      <div className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Sell Products (POS)</h1>
          <p className="mt-1 text-sm text-slate-500">
            Select products, collect payment via Dynamic UPI QR / Cash / Card &amp; auto-deduct stock
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setRefreshing(true); setReloadKey((k) => k + 1); }}
          disabled={refreshing}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
        >
          <Icon name="refresh" className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        {/* Product Picker */}
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
            <div className="relative min-w-[200px] flex-1">
              <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search product name, code, SKU or brand"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-indigo-400"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none"
            >
              <option value="">All Categories</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="scrollbar-thin max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
            {data.products.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-400">No products match your search.</p>
            ) : (
              data.products.map((p) => {
                const avail = p.sellableStock ?? p.currentStock ?? 0;
                const inCart = cart.find((c) => c.product.id === p.id);
                const disabled = avail <= 0 || (inCart && inCart.quantity >= avail);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-indigo-50/30">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{p.name}</p>
                      <p className="text-xs text-slate-400">
                        <span className="font-mono">{p.productCode}</span>
                        {p.category?.name && ` · ${p.category.name}`}
                        {" · "}Sellable: <b className={avail <= 0 ? "text-rose-600" : "text-slate-700"}>{avail} {p.unit}</b>
                        {p.quarantinedStock > 0 && <span className="ml-1 text-amber-600">({p.quarantinedStock} quarantined)</span>}
                        {p.expiredStock > 0 && <span className="ml-1 text-rose-600">({p.expiredStock} expired)</span>}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-extrabold tabular-nums text-slate-900">{formatMoney(p.sellingPrice)}</p>
                        <p className="text-[10px] text-slate-400">MRP (incl. tax)</p>
                      </div>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => addToCart(p)}
                        className="cursor-pointer rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        {inCart ? `Added (${inCart.quantity})` : "Add"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Cart + Dynamic UPI QR Checkout */}
        <section className="card p-5 h-fit">
          <h2 className="text-base font-extrabold text-slate-900">Checkout &amp; Payment</h2>
          <p className="text-xs text-slate-400">Tracked under your account &amp; visible to Admin</p>

          <form onSubmit={submitSale} noValidate className="mt-4 space-y-4">
            {submitErr && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {submitErr}
              </div>
            )}

            {cart.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                Select products from the left to build a bill.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {cart.map(({ product, quantity }) => (
                  <div key={product.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-800">{product.name}</p>
                      <p className="text-[11px] text-slate-400">{formatMoney(product.sellingPrice)} × {quantity} {product.unit}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setCartQty(product.id, quantity - 1)} className="h-7 w-7 cursor-pointer rounded-lg border border-slate-200 text-xs font-bold hover:bg-slate-50">-</button>
                      <input
                        type="number"
                        min="1"
                        step={isDiscreteUnit(product.unit) ? "1" : "0.01"}
                        max={isDiscreteUnit(product.unit) ? Math.floor(product.sellableStock ?? product.currentStock) : product.sellableStock ?? product.currentStock}
                        value={quantity}
                        onChange={(e) => setCartQty(product.id, e.target.value)}
                        className="w-12 rounded-lg border border-slate-200 py-1 text-center text-xs font-bold"
                      />
                      <button type="button" onClick={() => setCartQty(product.id, quantity + 1)} className="h-7 w-7 cursor-pointer rounded-lg border border-slate-200 text-xs font-bold hover:bg-slate-50">+</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <PatientAutoSuggestInputs
              patientName={patientName}
              patientPhone={patientPhone}
              patientCode={patientCode}
              fetchSuggestions={(term) => inventoryApi.salesPatients(term)}
              onChange={({ patientName: n, patientPhone: p, patientId: pid, patientCode: pcode }) => {
                setPatientName(n);
                setPatientPhone(p);
                setPatientId(pid);
                setPatientCode(pcode);
              }}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">Store Location</span>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none"
                >
                  {data.locations.filter((l) => l.isActive).map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  Discount {maxDisc > 0 ? `(Max ${maxDisc}%)` : "(Admin Locked)"}
                </span>
                <div className="flex">
                  <input
                    type="number"
                    min="0"
                    max={discountType === "percent" ? maxDisc : totals.maxAllowedAmt || undefined}
                    step="any"
                    value={maxDisc > 0 ? discountValue : "0"}
                    disabled={maxDisc <= 0}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full min-w-0 rounded-l-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400 disabled:bg-slate-50 disabled:text-slate-400"
                  />
                  <select
                    disabled={maxDisc <= 0}
                    value={discountType}
                    onChange={(e) => {
                      setDiscountType(e.target.value);
                      setDiscountValue("0");
                    }}
                    className="cursor-pointer rounded-r-xl border border-l-0 border-slate-200 bg-slate-50 px-2.5 py-2 text-sm font-bold text-slate-700 outline-none focus:border-indigo-400 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="percent">%</option>
                    <option value="amount">₹</option>
                  </select>
                </div>
              </label>
            </div>

            {/* Totals */}
            <div className="space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between text-slate-600"><span>Subtotal (MRP)</span><span className="font-bold tabular-nums">{formatMoney(totals.subtotal)}</span></div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-amber-700"><span>Discount ({totals.discPct}%)</span><span className="font-bold tabular-nums">-{formatMoney(totals.discountAmount)}</span></div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
                <span>Payable Total</span>
                <span className="tabular-nums text-indigo-700">{formatMoney(totals.grandTotal)}</span>
              </div>
              <p className="text-right text-[11px] text-slate-400">
                MRP is inclusive of all taxes{totals.taxTotal > 0 ? ` (incl. GST ${formatMoney(totals.taxTotal)})` : ""}
              </p>
            </div>

            {/* Payment Method */}
            <div>
              <span className="mb-1.5 block text-xs font-bold text-slate-600">Payment Method *</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.key}
                    type="button"
                    onClick={() => setPaymentMethod(pm.key)}
                    className={`cursor-pointer rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                      paymentMethod === pm.key
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-100"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Split Payment Breakdown Inputs */}
            {paymentMethod === "split" && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-3">
                {!(totals.grandTotal > 0) ? (
                  <p className="text-xs font-semibold text-amber-800">
                    Add products from the left first to split payment amounts across Cash, UPI &amp; Card.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                        Split Payment (Bill: {formatMoney(totals.grandTotal)})
                      </span>
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          Math.abs(splitRemaining) <= 0.01 ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {Math.abs(splitRemaining) <= 0.01
                          ? `Matched ${formatMoney(totals.grandTotal)}`
                          : splitRemaining > 0
                            ? `Remaining: ${formatMoney(splitRemaining)}`
                            : `Over by: ${formatMoney(Math.abs(splitRemaining))}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-slate-600">Cash (₹)</span>
                        <input
                          type="number"
                          min="0"
                          max={totals.grandTotal}
                          step="any"
                          value={splitCash}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "") return setSplitCash("");
                            const n = Number(val);
                            if (!Number.isNaN(n)) setSplitCash(String(Math.min(totals.grandTotal, Math.max(0, n))));
                          }}
                          placeholder="0"
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-bold outline-none focus:border-indigo-400"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-slate-600">UPI / QR (₹)</span>
                        <input
                          type="number"
                          min="0"
                          max={totals.grandTotal}
                          step="any"
                          value={splitUpi}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "") return setSplitUpi("");
                            const n = Number(val);
                            if (!Number.isNaN(n)) setSplitUpi(String(Math.min(totals.grandTotal, Math.max(0, n))));
                          }}
                          placeholder="0"
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-bold outline-none focus:border-indigo-400"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-slate-600">Card (₹)</span>
                        <input
                          type="number"
                          min="0"
                          max={totals.grandTotal}
                          step="any"
                          value={splitCard}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "") return setSplitCard("");
                            const n = Number(val);
                            if (!Number.isNaN(n)) setSplitCard(String(Math.min(totals.grandTotal, Math.max(0, n))));
                          }}
                          placeholder="0"
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-bold outline-none focus:border-indigo-400"
                        />
                      </label>
                    </div>
                    {splitRemaining > 0.01 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-semibold text-slate-500">Quick fill remaining ({formatMoney(splitRemaining)}):</span>
                        <button
                          type="button"
                          onClick={() => setSplitUpi(String(round2(splitUpiNum + splitRemaining)))}
                          className="cursor-pointer rounded-lg bg-indigo-100 px-2 py-0.5 font-bold text-indigo-700 hover:bg-indigo-200"
                        >
                          → UPI
                        </button>
                        <button
                          type="button"
                          onClick={() => setSplitCash(String(round2(splitCashNum + splitRemaining)))}
                          className="cursor-pointer rounded-lg bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700 hover:bg-emerald-200"
                        >
                          → Cash
                        </button>
                        <button
                          type="button"
                          onClick={() => setSplitCard(String(round2(splitCardNum + splitRemaining)))}
                          className="cursor-pointer rounded-lg bg-sky-100 px-2 py-0.5 font-bold text-sky-700 hover:bg-sky-200"
                        >
                          → Card
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Dynamic UPI QR Box */}
            {(paymentMethod === "upi_qr" || (paymentMethod === "split" && totals.grandTotal > 0 && splitUpiNum > 0)) && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 text-center">
                {!config?.upiConfigured ? (
                  <p className="text-xs font-semibold text-rose-600">
                    Clinic UPI ID is not configured in Admin Settings. Please ask Admin to add a UPI ID or collect Cash/Card.
                  </p>
                ) : paymentMethod === "split" && !isSplitMatched ? (
                  <p className="text-xs font-semibold text-amber-800">
                    Split total must equal Payable Total ({formatMoney(totals.grandTotal)}) to generate the exact UPI QR code.
                  </p>
                ) : !(upiDueAmount > 0) ? (
                  <p className="text-xs text-indigo-700">Add products above to generate the exact-amount Dynamic UPI QR code.</p>
                ) : (
                  <div className="flex flex-col items-center">
                    {qrDataUrl && (
                      <img src={qrDataUrl} alt="Dynamic UPI QR Code" className="h-44 w-44 rounded-2xl bg-white p-2 shadow-md" />
                    )}
                    <p className="mt-2 text-sm font-extrabold text-slate-900">
                      Scan to Pay {formatMoney(upiDueAmount)}{paymentMethod === "split" ? " (UPI Share)" : ""}
                    </p>
                    <p className="text-xs text-slate-500">{config.upiMerchantName} · {config.upiId}</p>
                  </div>
                )}
              </div>
            )}

            {totals.grandTotal > 0 && (paymentMethod === "upi_qr" || paymentMethod === "card" || (paymentMethod === "split" && (splitUpiNum > 0 || splitCardNum > 0))) && (
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  {paymentMethod === "card" ? "Card Auth / Slip Ref (optional)" : "UPI Transaction / UTR Ref (optional)"}
                </span>
                <input
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Enter last 6 digits or UTR"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={submitting || !cart.length}
              className="w-full cursor-pointer rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:from-indigo-700 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Completing Sale…" : `Complete Sale · ${formatMoney(totals.grandTotal)}`}
            </button>
          </form>
        </section>
      </div>

      {/* My Recent Sales */}
      <section className="card overflow-hidden">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-extrabold text-slate-900">My Recent Sales</h2>
          <p className="text-xs text-slate-400">Latest bills created by you (synced to Admin Sales Ledger)</p>
        </header>
        {data.mySales.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">No sales recorded by you yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Sale #</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Time</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.mySales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-700">{s.saleNumber}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {s.items.map((i) => (
                        <div key={i.id}>
                          <span className="font-semibold text-slate-800">{i.productName}</span> × {i.quantity}{" "}
                          <span className="text-slate-400">({formatMoney(i.lineTotal)})</span>
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-semibold text-slate-800">{s.patientName || "Walk-in"}</p>
                      {s.patientPhone && <p className="text-[11px] text-slate-400">{s.patientPhone}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {s.paymentMethod === "split" && s.paymentSplit ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {Number(s.paymentSplit.cash) > 0 && (
                            <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                              Cash {formatMoney(s.paymentSplit.cash)}
                            </span>
                          )}
                          {Number(s.paymentSplit.upi_qr) > 0 && (
                            <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-200">
                              UPI {formatMoney(s.paymentSplit.upi_qr)}
                            </span>
                          )}
                          {Number(s.paymentSplit.card) > 0 && (
                            <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-200">
                              Card {formatMoney(s.paymentSplit.card)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="font-bold text-slate-700">
                          {PAY_LABEL[s.paymentMethod] || s.paymentMethod} ({formatMoney(s.grandTotal)})
                        </span>
                      )}
                      {s.paymentReference && <p className="mt-0.5 font-mono text-[11px] text-slate-400">Ref: {s.paymentReference}</p>}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold tabular-nums text-emerald-700">{formatMoney(s.grandTotal)}</td>
                    <td className="px-4 py-3 text-right text-xs text-slate-400">{formatTime(s.soldAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCompletedSale(s)}
                          className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          View / Edit Patient
                        </button>
                        <button
                          type="button"
                          onClick={() => exportSaleReceiptPdf(s)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          title="Download PDF Receipt"
                        >
                          <Icon name="download" className="h-3.5 w-3.5" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => printSaleReceipt(s)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                        >
                          <Icon name="printer" className="h-3.5 w-3.5" />
                          Print
                        </button>
                        <button
                          type="button"
                          onClick={() => setWaSale(s)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                          title="Send Receipt & PDF via WhatsApp Web"
                        >
                          <Icon name="whatsapp" className="h-3.5 w-3.5" />
                          WhatsApp
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {completedSale && (
        <ReceiptModal
          key={completedSale.id}
          sale={completedSale}
          onClose={() => setCompletedSale(null)}
          onWhatsApp={(s) => setWaSale(s)}
          onCustomerSaved={(updatedSale) => {
            setCompletedSale(updatedSale);
            setData((prev) =>
              prev
                ? { ...prev, mySales: prev.mySales.map((row) => (row.id === updatedSale.id ? updatedSale : row)) }
                : prev,
            );
          }}
        />
      )}

      {waSale && (
        <WhatsAppReceiptModal
          title={`WhatsApp Sale Receipt · ${waSale.saleNumber}`}
          subtitle={`${waSale.patientName || "Walk-in Customer"}${waSale.branch?.name ? ` · ${waSale.branch.name}` : ""}`}
          initialPhone={waSale.patientPhone || ""}
          initialMessage={buildSaleWhatsAppMessage(waSale)}
          defaultFilename={`${waSale.saleNumber || "receipt"}.pdf`}
          buildPdfBlob={() => exportSaleReceiptPdf(waSale, undefined, { returnBlob: true })}
          onClose={() => setWaSale(null)}
        />
      )}
    </div>
  );
}
