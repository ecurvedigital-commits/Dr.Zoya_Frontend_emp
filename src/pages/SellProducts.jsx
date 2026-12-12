import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { inventoryApi } from "../api/services";
import { errorMessage } from "../api/axios";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";
import { formatMoney, formatTime } from "../utils/attendance";

const PAYMENT_METHODS = [
  { key: "upi_qr", label: "UPI / Dynamic QR" },
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
];

const PAY_LABEL = { upi_qr: "UPI / QR", cash: "Cash", card: "Card" };

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
const isDiscreteUnit = (unit) => ["tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules"].includes(String(unit || "").trim().toLowerCase());

function ReceiptModal({ sale, onClose }) {
  if (!sale) return null;
  return (
    <Modal open onClose={onClose} label="Sale Completed">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 bg-emerald-50/70 px-6 py-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">Sale Recorded</p>
            <h3 className="mt-0.5 font-mono text-xl font-extrabold text-slate-900">{sale.saleNumber}</h3>
            <p className="text-xs text-slate-500">Payment: {PAY_LABEL[sale.paymentMethod] || sale.paymentMethod}</p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 p-6">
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
          <button type="button" onClick={onClose} className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-700">
            Done
          </button>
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
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("upi_qr");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [submitErr, setSubmitErr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState(null);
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
    const rawDisc = Number(discountPercent || 0);
    const discPct = Math.max(0, Math.min(maxDisc, Number.isNaN(rawDisc) ? 0 : rawDisc));
    const lines = cart.map(({ product, quantity }) => ({
      product,
      quantity,
      lineSub: round2(quantity * Number(product.sellingPrice || 0)),
    }));
    const subtotal = round2(lines.reduce((sum, l) => sum + l.lineSub, 0));
    const discountAmount = round2((subtotal * discPct) / 100);
    const grandTotal = round2(Math.max(0, subtotal - discountAmount));
    const factor = subtotal > 0 ? grandTotal / subtotal : 1;
    const taxTotal = round2(
      lines.reduce((sum, l) => {
        const tp = Number(l.product.taxPercent || 0);
        const net = round2(l.lineSub * factor);
        return sum + (tp > 0 ? round2(net - net / (1 + tp / 100)) : 0);
      }, 0),
    );
    return { subtotal, discPct, discountAmount, taxTotal, grandTotal };
  }, [cart, discountPercent, maxDisc]);

  // Dynamic UPI QR generation whenever amount or payment method changes
  useEffect(() => {
    if (paymentMethod !== "upi_qr" || !config?.upiConfigured || !(totals.grandTotal > 0)) {
      return;
    }
    let cancelled = false;
    const uri = `upi://pay?${new URLSearchParams({
      pa: config.upiId,
      pn: config.upiMerchantName || "Clinic",
      am: totals.grandTotal.toFixed(2),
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
  }, [paymentMethod, config?.upiConfigured, config?.upiId, config?.upiMerchantName, totals.grandTotal, patientName]);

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
    const reqDisc = Number(discountPercent || 0);
    if (reqDisc < 0 || reqDisc > maxDisc) {
      return setSubmitErr(maxDisc === 0 ? "Discounts are disabled by the admin." : `Discount cannot exceed ${maxDisc}%.`);
    }
    if (paymentMethod === "upi_qr" && !config?.upiConfigured) {
      return setSubmitErr("Clinic UPI ID is not configured in Admin Settings. Choose Cash/Card or ask Admin.");
    }

    setSubmitting(true);
    setSubmitErr("");
    try {
      const res = await inventoryApi.createSale({
        locationId: locationId || undefined,
        patientName: patientName.trim() || undefined,
        patientPhone: patientPhone.trim() || undefined,
        paymentMethod,
        paymentReference: paymentReference.trim() || undefined,
        discountPercent: reqDisc,
        notes: notes.trim() || undefined,
        idempotencyKey: idemKey,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      });
      setCompletedSale(res.sale);
      setCart([]);
      setPatientName("");
      setPatientPhone("");
      setDiscountPercent("0");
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

          <form onSubmit={submitSale} className="mt-4 space-y-4">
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

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">Patient Name</span>
                <input
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="Optional / Walk-in"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">Patient Phone</span>
                <input
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
                />
              </label>
            </div>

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
                  Discount % {maxDisc > 0 ? `(Max ${maxDisc}%)` : "(Admin Locked)"}
                </span>
                <input
                  type="number"
                  min="0"
                  max={maxDisc}
                  step="0.5"
                  value={maxDisc > 0 ? discountPercent : "0"}
                  disabled={maxDisc <= 0}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400 disabled:bg-slate-50 disabled:text-slate-400"
                />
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
              <div className="grid grid-cols-3 gap-2">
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

            {/* Dynamic UPI QR Box */}
            {paymentMethod === "upi_qr" && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 text-center">
                {!config?.upiConfigured ? (
                  <p className="text-xs font-semibold text-rose-600">
                    Clinic UPI ID is not configured in Admin Settings. Please ask Admin to add a UPI ID or collect Cash/Card.
                  </p>
                ) : totals.grandTotal <= 0 ? (
                  <p className="text-xs text-indigo-700">Add products above to generate the exact-amount Dynamic UPI QR code.</p>
                ) : (
                  <div className="flex flex-col items-center">
                    {qrDataUrl && (
                      <img src={qrDataUrl} alt="Dynamic UPI QR Code" className="h-44 w-44 rounded-2xl bg-white p-2 shadow-md" />
                    )}
                    <p className="mt-2 text-sm font-extrabold text-slate-900">Scan to Pay {formatMoney(totals.grandTotal)}</p>
                    <p className="text-xs text-slate-500">{config.upiMerchantName} · {config.upiId}</p>
                  </div>
                )}
              </div>
            )}

            {(paymentMethod === "upi_qr" || paymentMethod === "card") && (
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  {paymentMethod === "upi_qr" ? "UPI Transaction / UTR Ref (optional)" : "Card Auth / Slip Ref (optional)"}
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.mySales.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-700">{s.saleNumber}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {s.items.map((i) => `${i.productName} × ${i.quantity}`).join(", ")}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{s.patientName || "Walk-in"}</td>
                    <td className="px-4 py-3 text-xs font-bold text-slate-700">{PAY_LABEL[s.paymentMethod] || s.paymentMethod}</td>
                    <td className="px-4 py-3 text-right font-extrabold tabular-nums text-emerald-700">{formatMoney(s.grandTotal)}</td>
                    <td className="px-4 py-3 text-right text-xs text-slate-400">{formatTime(s.soldAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ReceiptModal sale={completedSale} onClose={() => setCompletedSale(null)} />
    </div>
  );
}
