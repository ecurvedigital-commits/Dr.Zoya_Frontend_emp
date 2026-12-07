import { useCallback, useEffect, useState } from "react";
import { inventoryApi } from "../api/services";
import { errorMessage } from "../api/axios";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";
import { formatTime } from "../utils/attendance";

const STOCK_BADGE = {
  in_stock: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  low_stock: "bg-amber-50 text-amber-700 ring-amber-200",
  out_of_stock: "bg-rose-50 text-rose-700 ring-rose-200",
};

const STOCK_LABEL = {
  in_stock: "In Stock",
  low_stock: "Low Stock",
  out_of_stock: "Out of Stock",
};

function ConsumeModal({ product, locations, onClose, onSaved }) {
  const [locationId, setLocationId] = useState(locations.find((l) => l.isDefault)?.id || locations[0]?.id || "");
  const [quantity, setQuantity] = useState("1");
  const [batchId, setBatchId] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [reason, setReason] = useState("");
  const [batches, setBatches] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [idemKey] = useState(() =>
    crypto.randomUUID ? `emp-${crypto.randomUUID()}` : `emp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    if (!product?.id) return;
    inventoryApi
      .batches({ productId: product.id, locationId: locationId || undefined, status: "active", limit: 50 })
      .then((res) => setBatches(res.items || []))
      .catch(() => setBatches([]));
  }, [product?.id, locationId]);

  const submit = async (e) => {
    e.preventDefault();
    if (Number(quantity) <= 0) return setError("Quantity must be greater than 0.");
    if (reason.trim().length < 3) return setError("Please enter usage reason (e.g. Patient treatment).");
    setSaving(true);
    setError("");
    try {
      await inventoryApi.consume({
        productId: product.id,
        locationId: locationId || undefined,
        quantity: Number(quantity),
        batchId: batchId || undefined,
        referenceNumber: referenceNumber.trim() || undefined,
        reason: reason.trim(),
        idempotencyKey: idemKey,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to log stock consumption."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Log Clinic Consumption">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">Log Clinic Consumption</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {product.name} · Available: <b>{product.currentStock} {product.unit}</b>
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-6">
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Location</span>
              <select
                value={locationId}
                onChange={(e) => { setLocationId(e.target.value); setBatchId(""); }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              >
                {locations.filter((l) => l.isActive).map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Quantity ({product.unit}) *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              />
            </label>
          </div>
          {product.trackBatch && batches.length > 0 && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Batch (auto-picks earliest expiry if blank)</span>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              >
                <option value="">Auto-select (FEFO)</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchNumber} · Avail {b.availableQuantity} {b.expiryDate ? `· Exp ${b.expiryDate}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Treatment / Reference No. (optional)</span>
            <input
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. Procedure / Room #"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Usage Reason *</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Facial procedure / Dental filling"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
              {saving ? "Saving…" : "Deduct Stock"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export default function Inventory() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [stockStatus, setStockStatus] = useState("all");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [consumeProduct, setConsumeProduct] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 350);
    return () => window.clearTimeout(id);
  }, [q]);

  const load = useCallback(async () => {
    const [stock, cats, locs, txns] = await Promise.all([
      inventoryApi.stock({ q: query || undefined, category: category || undefined, stockStatus, limit: 50 }),
      inventoryApi.categories(),
      inventoryApi.locations(),
      inventoryApi.transactions({ type: "outward", limit: 10 }),
    ]);
    return {
      items: stock.items || [],
      categories: cats.items || [],
      locations: locs.items || [],
      recentTxns: txns.items || [],
    };
  }, [query, category, stockStatus]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load clinic inventory."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, reloadKey]);

  return (
    <div className="space-y-6">
      <div className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Clinic Inventory</h1>
          <p className="mt-1 text-sm text-slate-500">Check live product stock and log clinic treatment consumption</p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <Icon name="refresh" className="h-4 w-4" /> Refresh
        </button>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search product name, code, SKU or brand"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-800 outline-none focus:border-indigo-400"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none"
          >
            <option value="">All Categories</option>
            {(data?.categories || []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={stockStatus}
            onChange={(e) => setStockStatus(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none"
          >
            <option value="all">All Stock Levels</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
        </div>

        {loading && !data ? (
          <Spinner label="Loading clinic stock…" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={load} />
        ) : data.items.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500">No inventory products match your filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Available Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-indigo-50/30">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-800">{p.name}</p>
                      <p className="font-mono text-xs text-slate-400">{p.productCode}{p.brand ? ` · ${p.brand}` : ""}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.category?.name || "—"}</td>
                    <td className="px-4 py-3 text-right font-extrabold tabular-nums text-slate-900">
                      {p.currentStock} {p.unit}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${STOCK_BADGE[p.stockStatus] || ""}`}>
                        {STOCK_LABEL[p.stockStatus] || p.stockStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={p.currentStock <= 0}
                        onClick={() => setConsumeProduct(p)}
                        className="cursor-pointer rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Log Usage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data?.recentTxns?.length > 0 && (
        <section className="card overflow-hidden">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-extrabold text-slate-900">Recent Clinic Usage</h2>
            <p className="text-xs text-slate-400">Latest stock deductions</p>
          </header>
          <ul className="divide-y divide-slate-100">
            {data.recentTxns.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-bold text-slate-800">{tx.product?.name}</p>
                  <p className="text-xs text-slate-400">
                    {tx.reason || "Usage"} · {tx.performedBy?.name || "Staff"} · {formatTime(tx.occurredAt)}
                  </p>
                </div>
                <span className="text-sm font-extrabold tabular-nums text-rose-600">
                  -{tx.quantity} {tx.product?.unit}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {consumeProduct && (
        <ConsumeModal
          product={consumeProduct}
          locations={data?.locations || []}
          onClose={() => setConsumeProduct(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
    </div>
  );
}
