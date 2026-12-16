import { useCallback, useEffect, useState } from "react";
import { inventoryApi } from "../api/services";
import { errorMessage } from "../api/axios";
import { useApp } from "../context/appContext";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";
import {
  CategoryFormModal,
  DiscrepancyModal,
  EditBatchModal,
  ProductFormModal,
  ReceivePOModal,
  TransferModal,
} from "../components/InventoryModals";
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

const BATCH_BADGE = {
  active: "bg-emerald-50 text-emerald-700",
  near_expiry: "bg-amber-50 text-amber-700",
  expired: "bg-rose-50 text-rose-700",
  quarantined: "bg-slate-200 text-slate-700",
  depleted: "bg-slate-100 text-slate-400",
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
    let cancelled = false;
    inventoryApi
      .batches({ productId: product.id, locationId: locationId || undefined, status: "active", limit: 50 })
      .then((res) => {
        if (!cancelled) setBatches(res.items || []);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      });
    return () => {
      cancelled = true;
    };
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
              {product.name} · Available: <b>{product.sellableStock ?? product.currentStock} {product.unit}</b>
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
                onChange={(e) => {
                  setLocationId(e.target.value);
                  setBatchId("");
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              >
                {locations
                  .filter((l) => l.isActive)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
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
          {batches.length > 0 && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Batch (auto FEFO if blank)</span>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
              >
                <option value="">Auto (FEFO — earliest expiry first)</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchNumber} · Avail {b.availableQuantity}
                    {b.expiryDate ? ` (Exp ${b.expiryDate})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Procedure / Patient Reference</span>
            <input
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. Patient # / Treatment Room"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Usage Reason *</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Used in HydraFacial / Root canal procedure"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2 text-sm font-bold text-white shadow-sm disabled:opacity-60"
            >
              {saving ? "Recording…" : "Deduct Stock"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export default function Inventory() {
  const { user } = useApp();
  const isManager = Boolean(user?.canManageInventory);

  const [tab, setTab] = useState("stock");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [stockStatus, setStockStatus] = useState("all");
  const [batchStatus, setBatchStatus] = useState("all");
  const [data, setData] = useState(null);
  const [batchesData, setBatchesData] = useState([]);
  const [poList, setPoList] = useState([]);
  const [grnList, setGrnList] = useState([]);
  const [dscList, setDscList] = useState([]);
  const [trashedList, setTrashedList] = useState([]);
  const [restoringId, setRestoringId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const [consumeProduct, setConsumeProduct] = useState(null);
  const [discrepancyProduct, setDiscrepancyProduct] = useState(null); // null | {} | product
  const [productModal, setProductModal] = useState(null); // null | {} | product
  const [showCatModal, setShowCatModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [receivePo, setReceivePo] = useState(null);
  const [editBatch, setEditBatch] = useState(null);
  const [trashTarget, setTrashTarget] = useState(null);
  const [trashBusy, setTrashBusy] = useState(false);
  const [trashErr, setTrashErr] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);

  const load = useCallback(async () => {
    const reqs = [
      inventoryApi.stock({ q: query || undefined, category: category || undefined, stockStatus, limit: 100 }),
      inventoryApi.categories({ status: "active" }),
      inventoryApi.locations(),
      inventoryApi.transactions({ limit: 15 }),
      inventoryApi.batches({ status: batchStatus, q: query || undefined, limit: 60 }),
      inventoryApi.discrepancies({ status: "all", limit: 40 }),
    ];
    if (isManager) {
      reqs.push(inventoryApi.purchaseOrders({ limit: 30 }));
      reqs.push(inventoryApi.goodsReceipts({ limit: 20 }));
      reqs.push(inventoryApi.products({ status: "inactive", q: query || undefined, limit: 100 }));
    }

    const res = await Promise.all(reqs);
    return {
      items: res[0].items || [],
      categories: res[1].items || [],
      locations: res[2].items || [],
      recentTxns: res[3].items || [],
      batches: res[4].items || [],
      discrepancies: res[5].items || [],
      pos: isManager ? res[6]?.items || [] : [],
      grns: isManager ? res[7]?.items || [] : [],
      trashed: isManager ? res[8]?.items || [] : [],
    };
  }, [query, category, stockStatus, batchStatus, isManager]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setBatchesData(res.batches);
        setDscList(res.discrepancies);
        setPoList(res.pos);
        setGrnList(res.grns);
        setTrashedList(res.trashed);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load clinic inventory."));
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

  const toggleBatchStatus = async (b) => {
    const next = b.status === "quarantined" ? "active" : "quarantined";
    try {
      await inventoryApi.updateBatchStatus(b.id, { status: next });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err, "Could not update batch status."));
    }
  };

  const openDscCount = dscList.filter((d) => d.status === "open").length;

  const tabs = [
    { key: "stock", label: "Stock & Usage" },
    { key: "batches", label: "Batches & Expiry" },
    ...(isManager ? [{ key: "inward", label: `Receive PO (${poList.length})` }] : []),
    { key: "discrepancies", label: openDscCount > 0 ? `Discrepancies (${openDscCount})` : "Discrepancies" },
    ...(isManager ? [{ key: "trash", label: `Trash (${trashedList.length})` }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
              {isManager ? "Inventory Manager" : "Inventory View"}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Clinic Inventory</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isManager
              ? "Manage products, receive PO deliveries, transfer stock, quarantine batches & report count mismatches"
              : "Check live product stock, log clinic treatment consumption & report stock discrepancies"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManager && (
            <>
              <button
                type="button"
                onClick={() => setShowCatModal(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Categories
              </button>
              {(data?.locations || []).filter((l) => l.isActive).length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowTransferModal(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Transfer Stock
                </button>
              )}
              <button
                type="button"
                onClick={() => setProductModal({})}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                + Add Product
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setDiscrepancyProduct({})}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
          >
            Report Mismatch
          </button>
          <button
            type="button"
            onClick={() => { setRefreshing(true); setReloadKey((k) => k + 1); }}
            disabled={refreshing}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
          >
            <Icon name="refresh" className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-slate-200/70 p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === t.key ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <Spinner label="Loading clinic stock…" />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : (
        <>
          {tab === "stock" && (
            <>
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

                {!data.items.length ? (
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
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.items.map((p) => {
                          const avail = p.sellableStock ?? p.currentStock ?? 0;
                          return (
                            <tr key={p.id} className="hover:bg-indigo-50/30">
                              <td className="px-4 py-3">
                                <p className="font-bold text-slate-800">{p.name}</p>
                                <p className="font-mono text-xs text-slate-400">
                                  {p.productCode}
                                  {p.brand ? ` · ${p.brand}` : ""}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">{p.category?.name || "—"}</td>
                              <td className="px-4 py-3 text-right font-extrabold tabular-nums text-slate-900">
                                <p>
                                  {avail} {p.unit}
                                </p>
                                {(p.quarantinedStock > 0 || p.expiredStock > 0) && (
                                  <p className="text-[10px] font-semibold text-amber-600">
                                    Total {p.currentStock} · {p.quarantinedStock > 0 ? `${p.quarantinedStock} quarantined` : `${p.expiredStock} expired`}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${STOCK_BADGE[p.stockStatus] || ""}`}>
                                  {STOCK_LABEL[p.stockStatus] || p.stockStatus}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {isManager && (
                                    <button
                                      type="button"
                                      onClick={() => setProductModal(p)}
                                      className="cursor-pointer rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                                    >
                                      Edit
                                    </button>
                                  )}
                                  {isManager && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTrashErr("");
                                        setTrashTarget(p);
                                      }}
                                      className={`cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
                                        Number(p.currentStock ?? 0) <= 0
                                          ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                                          : "border border-slate-200 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                                      }`}
                                      title={
                                        Number(p.currentStock ?? 0) <= 0
                                          ? "Move zero-stock product to Trash"
                                          : "Stock must be 0 before moving to Trash"
                                      }
                                    >
                                      Trash
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setDiscrepancyProduct(p)}
                                    className="cursor-pointer rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                                  >
                                    Mismatch
                                  </button>
                                  <button
                                    type="button"
                                    disabled={avail <= 0}
                                    onClick={() => setConsumeProduct(p)}
                                    className="cursor-pointer rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    Log Usage
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {data?.recentTxns?.length > 0 && (
                <section className="card overflow-hidden">
                  <header className="border-b border-slate-100 px-5 py-4">
                    <h2 className="text-base font-extrabold text-slate-900">Recent Clinic Movements</h2>
                    <p className="text-xs text-slate-400">Latest stock inward, usage &amp; transfers</p>
                  </header>
                  <ul className="divide-y divide-slate-100">
                    {data.recentTxns.map((tx) => (
                      <li key={tx.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div>
                          <p className="text-sm font-bold text-slate-800">{tx.product?.name}</p>
                          <p className="text-xs text-slate-400">
                            {tx.reason || tx.type} · {tx.performedBy?.name || "Staff"} · {formatTime(tx.occurredAt)}
                          </p>
                        </div>
                        <span className={`text-sm font-extrabold tabular-nums ${tx.direction === "in" ? "text-emerald-600" : "text-rose-600"}`}>
                          {tx.direction === "in" ? "+" : "-"}
                          {tx.quantity} {tx.product?.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}

          {tab === "batches" && (
            <section className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
                <div className="relative min-w-[200px] flex-1 max-w-sm">
                  <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search batch #, product..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3 text-sm"
                  />
                </div>
                <select
                  value={batchStatus}
                  onChange={(e) => setBatchStatus(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
                >
                  <option value="all">All Batches</option>
                  <option value="active">Active</option>
                  <option value="near_expiry">Near Expiry</option>
                  <option value="expired">Expired</option>
                  <option value="quarantined">Quarantined</option>
                </select>
              </div>
              {!batchesData.length ? (
                <div className="py-12 text-center text-sm text-slate-500">No batches found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-max text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-400">
                        <th className="px-4 py-3">Batch #</th>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Location</th>
                        <th className="px-4 py-3">Expiry</th>
                        <th className="px-4 py-3 text-right">Available</th>
                        <th className="px-4 py-3">Status</th>
                        {isManager && <th className="px-4 py-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {batchesData.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-700">{b.batchNumber}</td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-800">{b.product?.name}</p>
                            <p className="font-mono text-xs text-slate-400">{b.product?.productCode}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">{b.location?.name || "—"}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{b.expiryDate || "No Expiry"}</td>
                          <td className="px-4 py-3 text-right font-extrabold tabular-nums">
                            {b.availableQuantity} {b.product?.unit}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${BATCH_BADGE[b.expiryState] || "bg-slate-100"}`}>
                              {b.expiryState.replace("_", " ")}
                            </span>
                          </td>
                          {isManager && (
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditBatch(b)}
                                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                >
                                  Edit
                                </button>
                                {b.availableQuantity > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleBatchStatus(b)}
                                    className={`cursor-pointer rounded-xl px-3 py-1 text-xs font-bold ${
                                      b.status === "quarantined"
                                        ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                        : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                                    }`}
                                  >
                                    {b.status === "quarantined" ? "Release" : "Quarantine"}
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {tab === "inward" && isManager && (
            <div className="space-y-6">
              <section className="card overflow-hidden">
                <header className="border-b border-slate-100 px-5 py-4">
                  <h2 className="text-base font-extrabold text-slate-900">Pending Purchase Orders to Receive</h2>
                  <p className="text-xs text-slate-400">Record delivered quantities, batches, mfg &amp; expiry dates (supplier pricing stays hidden)</p>
                </header>
                {!poList.length ? (
                  <div className="py-12 text-center text-sm text-slate-500">No open purchase orders waiting for goods receipt.</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {poList.map((po) => (
                      <div key={po.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-indigo-700">{po.poNumber}</span>
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 capitalize">
                              {po.status.replace("_", " ")}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-slate-800">Supplier: {po.supplier?.name || "—"}</p>
                          <p className="text-xs text-slate-400">
                            Ordered: {po.orderDate} · Items: {po.itemCount} · Store: {po.location?.name || "Main Store"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReceivePo(po)}
                          className="cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Receive Stock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {grnList.length > 0 && (
                <section className="card overflow-hidden">
                  <header className="border-b border-slate-100 px-5 py-4">
                    <h2 className="text-base font-extrabold text-slate-900">Recent Goods Receipts</h2>
                  </header>
                  <div className="divide-y divide-slate-100">
                    {grnList.map((g) => (
                      <div key={g.id} className="flex items-center justify-between px-5 py-3 text-sm">
                        <div>
                          <p className="font-mono text-xs font-extrabold text-emerald-700">{g.grnNumber} · PO {g.purchaseOrder?.poNumber}</p>
                          <p className="text-xs text-slate-500">
                            {g.supplier?.name || "—"} · Received {g.receivedDate} by {g.receivedBy?.name || "Staff"}
                          </p>
                        </div>
                        <span className="text-xs font-extrabold text-slate-700">
                          +{g.totalReceivedQty} units{g.totalDamagedQty > 0 ? ` (${g.totalDamagedQty} damaged)` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === "discrepancies" && (
            <section className="card overflow-hidden">
              <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Stock Discrepancy Reports</h2>
                  <p className="text-xs text-slate-400">Count mismatches submitted to Admin (Admin applies final stock adjustment)</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDiscrepancyProduct({})}
                  className="cursor-pointer rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
                >
                  + New Report
                </button>
              </header>
              {!dscList.length ? (
                <div className="py-12 text-center text-sm text-slate-500">No discrepancy reports submitted yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dscList.map((d) => (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-indigo-700">{d.discrepancyNumber}</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                              d.status === "open"
                                ? "bg-amber-50 text-amber-800"
                                : d.status === "adjusted"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {d.status === "open" ? "Pending Admin Review" : d.status}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-slate-800">
                          {d.product?.name} · {d.location?.name}{d.batchNumber ? ` (Batch ${d.batchNumber})` : ""}
                        </p>
                        <p className="text-xs text-slate-500">Reason: {d.reason} · By {d.reportedBy?.name || "Staff"}</p>
                        {d.resolutionNotes && (
                          <p className="text-xs font-semibold text-indigo-700 mt-0.5">Admin Note: {d.resolutionNotes}</p>
                        )}
                      </div>
                      <div className="text-right text-xs">
                        <p className="text-slate-500">System: <b>{d.systemQuantity}</b> → Counted: <b>{d.physicalCount}</b></p>
                        <p className={`text-sm font-extrabold ${d.varianceQuantity < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                          Variance: {d.varianceQuantity > 0 ? `+${d.varianceQuantity}` : d.varianceQuantity}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === "trash" && isManager && (
            <section className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Trashed Products ({trashedList.length})</h2>
                  <p className="text-xs text-slate-500">
                    Trashed items are hidden from active Stock &amp; POS billing. You can Restore products here; only Admin can permanently delete from Trash.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search trashed products…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white"
                  />
                </div>
              </header>

              {!trashedList.length ? (
                <div className="py-12 text-center text-sm text-slate-500">No trashed products in this branch.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">MRP</th>
                        <th className="px-4 py-3 text-right">Stock</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {trashedList.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-800">{p.name}</p>
                            {p.brand && <p className="text-xs text-slate-400">{p.brand}</p>}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-700">{p.productCode}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{p.category?.name || "—"}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-700">₹{p.sellingPrice}</td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-600">
                            {p.currentStock ?? 0} {p.unit}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={restoringId === p.id}
                              onClick={async () => {
                                setRestoringId(p.id);
                                setError("");
                                try {
                                  await inventoryApi.restoreProduct(p.id);
                                  setReloadKey((k) => k + 1);
                                } catch (e) {
                                  setError(errorMessage(e, "Failed to restore product."));
                                } finally {
                                  setRestoringId("");
                                }
                              }}
                              className="cursor-pointer rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              {restoringId === p.id ? "Restoring..." : "Restore"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {consumeProduct && (
        <ConsumeModal
          product={consumeProduct}
          locations={data?.locations || []}
          onClose={() => setConsumeProduct(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
      {discrepancyProduct !== null && (
        <DiscrepancyModal
          product={discrepancyProduct.id ? discrepancyProduct : null}
          products={data?.items || []}
          locations={data?.locations || []}
          onClose={() => setDiscrepancyProduct(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
      {productModal !== null && (
        <ProductFormModal
          product={productModal.id ? productModal : null}
          categories={data?.categories || []}
          locations={data?.locations || []}
          onClose={() => setProductModal(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
      {showCatModal && (
        <CategoryFormModal
          categories={data?.categories || []}
          onClose={() => setShowCatModal(false)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
      {showTransferModal && (
        <TransferModal
          products={data?.items || []}
          locations={data?.locations || []}
          onClose={() => setShowTransferModal(false)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
      {receivePo && (
        <ReceivePOModal
          po={receivePo}
          locations={data?.locations || []}
          onClose={() => setReceivePo(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
      {editBatch && (
        <EditBatchModal
          batch={editBatch}
          onClose={() => setEditBatch(null)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
      {trashTarget && (
        <Modal open onClose={() => setTrashTarget(null)} label="Move Product to Trash">
          <div className="rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900">
              {Number(trashTarget.currentStock ?? 0) > 0 ? "Cannot Move to Trash Yet" : "Move to Trash?"}
            </h3>
            {Number(trashTarget.currentStock ?? 0) > 0 ? (
              <div className="space-y-2 text-sm text-slate-600">
                <p>
                  <b>{trashTarget.name}</b> ({trashTarget.productCode}) still has{" "}
                  <b className="text-rose-600">
                    {trashTarget.currentStock} {trashTarget.unit}
                  </b>{" "}
                  available in stock.
                </p>
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Stock must reach <b>0</b> first (via <b>Log Usage</b>, POS sale, or Admin stock adjustment) before an employee can move this item to Trash.
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                Move <b>{trashTarget.name}</b> ({trashTarget.productCode}) to Trash? It will be hidden from active clinic inventory &amp; POS billing while preserving historical sales/logs. You can Restore it later; only Admin can permanently delete from Trash.
              </p>
            )}
            {trashErr && (
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{trashErr}</div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTrashTarget(null)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                {Number(trashTarget.currentStock ?? 0) > 0 ? "Close" : "Cancel"}
              </button>
              {Number(trashTarget.currentStock ?? 0) <= 0 && (
                <button
                  type="button"
                  disabled={trashBusy}
                  onClick={async () => {
                    setTrashBusy(true);
                    setTrashErr("");
                    try {
                      await inventoryApi.deleteProduct(trashTarget.id);
                      setTrashTarget(null);
                      setReloadKey((k) => k + 1);
                    } catch (e) {
                      setTrashErr(errorMessage(e, "Failed to move product to Trash."));
                    } finally {
                      setTrashBusy(false);
                    }
                  }}
                  className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {trashBusy ? "Moving..." : "Move to Trash"}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
