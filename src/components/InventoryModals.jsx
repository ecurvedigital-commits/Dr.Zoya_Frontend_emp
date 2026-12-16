import { useEffect, useState } from "react";
import { inventoryApi } from "../api/services";
import { errorMessage } from "../api/axios";
import Icon from "./Icon";
import Modal from "./Modal";
import { dateKey } from "../utils/attendance";

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const isDiscreteUnit = (value) => ["tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules"].includes(String(value || "").trim().toLowerCase());

export function DiscrepancyModal({ product: initialProduct, products = [], locations = [], onClose, onSaved }) {
  const defaultLoc = locations.find((l) => l.isDefault)?.id || locations[0]?.id || "";
  const [productId, setProductId] = useState(initialProduct?.id || products[0]?.id || "");
  const [locationId, setLocationId] = useState(defaultLoc);
  const [batchId, setBatchId] = useState("");
  const [batches, setBatches] = useState([]);
  const [physicalCount, setPhysicalCount] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const activeProduct = products.find((p) => p.id === productId) || initialProduct;
  const locBal = activeProduct?.locationBalances?.find((b) => b.locationId === locationId)?.quantity;
  const selectedBatch = batches.find((b) => b.id === batchId);
  const systemQty = selectedBatch ? selectedBatch.availableQuantity : locBal ?? activeProduct?.currentStock ?? 0;

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    inventoryApi
      .batches({ productId, locationId: locationId || undefined, limit: 50 })
      .then((res) => {
        if (!cancelled) setBatches(res.items || []);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      });
    return () => {
      cancelled = true;
    };
  }, [productId, locationId]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!productId) return setError("Please select a product.");
    if (physicalCount === "" || Number(physicalCount) < 0) {
      return setError("Enter valid counted quantity (0 or greater).");
    }
    if (reason.trim().length < 3) {
      return setError("Please enter reason for mismatch (at least 3 chars).");
    }
    setSaving(true);
    try {
      await inventoryApi.reportDiscrepancy({
        productId,
        locationId: locationId || undefined,
        batchId: batchId || undefined,
        physicalCount: Number(physicalCount),
        reason: reason.trim(),
        notes: notes.trim() || undefined,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Could not submit discrepancy report."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Report Stock Discrepancy">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 bg-amber-50/70 px-6 py-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-700">Stock Audit Mismatch</p>
            <h3 className="text-lg font-extrabold text-slate-900">Report Stock Discrepancy</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Admin reviews your count before any stock balance adjustment is applied.
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 p-6">
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          {!initialProduct && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Product *</span>
              <select
                value={productId}
                onChange={(e) => {
                  setProductId(e.target.value);
                  setBatchId("");
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.productCode})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Location</span>
              <select
                value={locationId}
                onChange={(e) => {
                  setLocationId(e.target.value);
                  setBatchId("");
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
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
              <span className="mb-1 block text-xs font-bold text-slate-600">Batch (optional)</span>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                <option value="">All / Location Total</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchNumber} ({b.availableQuantity} avail)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3.5 text-sm">
            <div>
              <span className="text-[11px] font-bold uppercase text-slate-400">System Balance</span>
              <p className="text-lg font-extrabold text-slate-800">
                {systemQty} {activeProduct?.unit || ""}
              </p>
            </div>
            <label className="block">
              <span className="text-[11px] font-bold uppercase text-indigo-700">Actual Count *</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={physicalCount}
                onChange={(e) => setPhysicalCount(e.target.value)}
                placeholder="Enter shelf count"
                className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold outline-none focus:border-indigo-400"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Reason *</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Broken vial found during shelf count, unrecorded treatment usage"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Additional Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional details for admin review"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full cursor-pointer rounded-2xl bg-amber-600 py-3 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {saving ? "Submitting Report..." : "Submit Discrepancy to Admin"}
          </button>
        </form>
      </div>
    </Modal>
  );
}

export function CategoryFormModal({ categories = [], onClose, onSaved }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (name.trim().length < 2) return setError("Category name must be at least 2 characters.");
    setSaving(true);
    try {
      await inventoryApi.createCategory({ name: name.trim(), description: description.trim() || undefined });
      setName("");
      setDescription("");
      onSaved();
    } catch (err) {
      setError(errorMessage(err, "Failed to create category."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Inventory Categories">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">Manage Categories</h3>
            <p className="text-xs text-slate-500">Add clinic inventory categories</p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New category name (e.g. Serums, Consumables)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
            />
            <div className="flex gap-2">
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description (optional)"
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
              />
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {saving ? "Adding..." : "Add"}
              </button>
            </div>
          </form>

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 rounded-2xl border border-slate-100">
            {categories.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <p className="font-bold text-slate-800">{c.name}</p>
                  {c.description && <p className="text-xs text-slate-400">{c.description}</p>}
                </div>
                <span className="text-xs font-semibold text-slate-400">{c.productCount ?? 0} items</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function ProductFormModal({ product, categories = [], locations = [], onClose, onSaved }) {
  const isEdit = Boolean(product);
  const [name, setName] = useState(product?.name || "");
  const [productCode, setProductCode] = useState(product?.productCode || "");
  const [sku, setSku] = useState(product?.sku || "");
  const [barcode, setBarcode] = useState(product?.barcode || "");
  const [category, setCategory] = useState(product?.category?.id || categories[0]?.id || "");
  const [brand, setBrand] = useState(product?.brand || "");
  const [unit, setUnit] = useState(product?.unit || "pcs");
  const [sellingPrice, setSellingPrice] = useState(product ? String(product.sellingPrice ?? 0) : "");
  const [unitsPerPack, setUnitsPerPack] = useState("1");
  const [packMrp, setPackMrp] = useState("");
  const [packPurchaseCost, setPackPurchaseCost] = useState("");
  const [taxPercent, setTaxPercent] = useState(product ? String(product.taxPercent ?? 0) : "0");
  const [minStock, setMinStock] = useState(product ? String(product.minStock ?? 0) : "5");
  const [reorderLevel, setReorderLevel] = useState(product ? String(product.reorderLevel ?? 0) : "10");
  const [trackBatch, setTrackBatch] = useState(Boolean(product?.trackBatch));
  const [trackExpiry, setTrackExpiry] = useState(Boolean(product?.trackExpiry));
  const [initialStock, setInitialStock] = useState(product ? String(product.currentStock ?? 0) : "0");
  const defaultLocId = locations.find((l) => l.isDefault)?.id || locations[0]?.id || "";
  const [locationId, setLocationId] = useState(defaultLocId);
  const [locBalances, setLocBalances] = useState([]);
  const [productBatches, setProductBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [stockReason, setStockReason] = useState("");
  const [loadingDetails, setLoadingDetails] = useState(isEdit);
  const [description, setDescription] = useState(product?.description || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [adjustIdemKey] = useState(() => `emp-adj-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    if (!isEdit || !product?.id) return;
    let cancelled = false;
    inventoryApi
      .getProduct(product.id)
      .then((res) => {
        if (cancelled) return;
        const p = res.product || {};
        if (p.description !== undefined) setDescription(p.description || "");
        if (p.sku !== undefined) setSku(p.sku || "");
        if (p.barcode !== undefined) setBarcode(p.barcode || "");
        if (p.brand !== undefined) setBrand(p.brand || "");
        const locs = res.locations || [];
        const batches = res.batches || [];
        setLocBalances(locs);
        setProductBatches(batches);
        const preferredLoc =
          locs.find((b) => b.location?.id === defaultLocId) ||
          locs.find((b) => Number(b.quantity) > 0) ||
          locs[0];
        const initLocId = preferredLoc?.location?.id || defaultLocId;
        setLocationId(initLocId);
        const initLocQty = preferredLoc ? Number(preferredLoc.quantity ?? 0) : Number(p.currentStock ?? product.currentStock ?? 0);
        setInitialStock(String(initLocQty));
        const locBatches = batches.filter((b) => !initLocId || b.location?.id === initLocId);
        const firstBatch = locBatches.find((b) => b.availableQuantity > 0) || locBatches[0] || null;
        setSelectedBatchId(firstBatch?.id || "");
        setBatchNumber(firstBatch?.batchNumber || "");
        setExpiryDate(firstBatch?.expiryDate || "");
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, product?.id, product?.currentStock, defaultLocId]);

  const activeLocBalance = locBalances.find((b) => b.location?.id === locationId);
  const originalLocQty = isEdit
    ? (activeLocBalance ? Number(activeLocBalance.quantity ?? 0) : locBalances.length ? 0 : Number(product?.currentStock ?? 0))
    : 0;
  const batchesAtLocation = productBatches.filter((b) => !locationId || b.location?.id === locationId);
  const selectedBatch = batchesAtLocation.find((b) => b.id === selectedBatchId) || null;

  const handleLocationChange = (nextLocId) => {
    setLocationId(nextLocId);
    const bal = locBalances.find((b) => b.location?.id === nextLocId);
    setInitialStock(String(bal ? Number(bal.quantity ?? 0) : 0));
    const nextBatches = productBatches.filter((b) => !nextLocId || b.location?.id === nextLocId);
    const first = nextBatches.find((b) => b.availableQuantity > 0) || nextBatches[0] || null;
    setSelectedBatchId(first?.id || "");
    setBatchNumber(first?.batchNumber || "");
    setExpiryDate(first?.expiryDate || "");
  };

  const handleBatchSelect = (nextBatchId) => {
    setSelectedBatchId(nextBatchId);
    const match = batchesAtLocation.find((b) => b.id === nextBatchId);
    setBatchNumber(match?.batchNumber || "");
    setExpiryDate(match?.expiryDate || "");
  };

  const packSize = Number(unitsPerPack);
  const packLabel = ["tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules"].includes(unit.trim().toLowerCase())
    ? "strip"
    : "pack";
  const unitSellingPrice = packSize > 0 ? round2(Number(packMrp || 0) / packSize) : 0;
  const unitPurchaseCost = packSize > 0 ? round2(Number(packPurchaseCost || 0) / packSize) : 0;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (name.trim().length < 2) return setError("Product name is required.");
    if (!category) return setError("Please select a category.");
    if (!unit.trim()) return setError("Enter the stock and sale unit (use tab for tablets).");
    if (!isEdit) {
      if (!Number.isInteger(packSize) || packSize < 1) return setError("Units per pack must be a whole number of at least 1.");
      if (isDiscreteUnit(unit) && initialStock !== "" && !Number.isInteger(Number(initialStock))) {
        return setError(`Opening stock must be a whole number of ${unit.trim()} units.`);
      }
      if (packMrp === "" || !Number.isFinite(Number(packMrp)) || Number(packMrp) < 0) {
        return setError(`Enter the ${packLabel} MRP.`);
      }
      if (packPurchaseCost !== "" && (!Number.isFinite(Number(packPurchaseCost)) || Number(packPurchaseCost) < 0)) {
        return setError(`Enter the supplier's ${packLabel} cost.`);
      }
    } else {
      if (sellingPrice === "" || !Number.isFinite(Number(sellingPrice)) || Number(sellingPrice) < 0) {
        return setError("Enter valid MRP / Selling Price.");
      }
      if (initialStock === "" || !Number.isFinite(Number(initialStock)) || Number(initialStock) < 0) {
        return setError("Stock quantity cannot be negative.");
      }
      if (isDiscreteUnit(unit) && !Number.isInteger(Number(initialStock))) {
        return setError(`Stock quantity must be a whole number of ${unit.trim()} units.`);
      }
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        productCode: productCode.trim() || undefined,
        sku: sku.trim() || undefined,
        barcode: barcode.trim() || undefined,
        category,
        brand: brand.trim() || undefined,
        unit: unit.trim(),
        sellingPrice: isEdit ? Number(sellingPrice) : unitSellingPrice,
        taxPercent: Number(taxPercent || 0),
        minStock: Number(minStock || 0),
        reorderLevel: Number(reorderLevel || 0),
        trackBatch: trackBatch || trackExpiry,
        trackExpiry,
        description: description.trim() || undefined,
      };
      if (isEdit) {
        await inventoryApi.updateProduct(product.id, payload);

        const nextBatchNum = batchNumber.trim();
        const nextExp = expiryDate || null;
        if (selectedBatch) {
          const batchChanged =
            (nextBatchNum && nextBatchNum !== selectedBatch.batchNumber) ||
            nextExp !== (selectedBatch.expiryDate || null);
          if (batchChanged) {
            await inventoryApi.updateBatch(selectedBatch.id, {
              ...(nextBatchNum && nextBatchNum !== selectedBatch.batchNumber ? { batchNumber: nextBatchNum } : {}),
              expiryDate: nextExp,
              reason: stockReason.trim() || "Batch / expiry corrected by staff",
            });
          }
        }

        const nextQty = Number(initialStock || 0);
        const qtyChanged = round2(nextQty) !== round2(originalLocQty);
        if (qtyChanged) {
          await inventoryApi.adjustStock({
            productId: product.id,
            locationId: locationId || undefined,
            adjustmentType: "set",
            targetQuantity: nextQty,
            ...(nextQty < originalLocQty && selectedBatch ? { batchId: selectedBatch.id } : {}),
            ...(nextQty > originalLocQty
              ? {
                  batchNumber: nextBatchNum || undefined,
                  expiryDate: nextExp || undefined,
                }
              : {}),
            reason: stockReason.trim() || "Opening / current stock quantity corrected by staff",
            idempotencyKey: adjustIdemKey,
          });
        }
      } else {
        await inventoryApi.createProduct({
          ...payload,
          ...(packPurchaseCost === "" ? {} : { purchasePrice: unitPurchaseCost }),
          initialStock: Number(initialStock || 0),
          locationId: Number(initialStock || 0) > 0 ? locationId || undefined : undefined,
          batchNumber: batchNumber.trim() || undefined,
          expiryDate: expiryDate || undefined,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to save product."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label={isEdit ? "Edit Product" : "Add Product"} maxWidth="max-w-3xl">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">{isEdit ? `Edit ${product.name}` : "Add New Product"}</h3>
            <p className="text-xs text-slate-500">
              {isEdit
                ? "Edit product details, unit, MRP, stock quantity, or batch expiry date (supplier cost remains Admin-only)."
                : "Enter pack prices once; stock and sales use the base unit shown below."}
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 overflow-y-auto p-6">
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-bold text-slate-600">Product Name *</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Augmentin 625mg Tablet"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Category *</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Brand</span>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid gap-3 grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Code (optional)</span>
              <input value={productCode} onChange={(e) => setProductCode(e.target.value)} placeholder="Auto PRD-" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">SKU</span>
              <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Optional" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Barcode</span>
              <input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Optional" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
          </div>

          <section className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
            <div>
              <h4 className="text-sm font-extrabold text-slate-800">Unit &amp; Pack Pricing</h4>
              <p className="mt-0.5 text-xs text-slate-500">
                {isEdit
                  ? "Update base unit, MRP per unit, GST %, or stock alert thresholds."
                  : "Enter the supplier item price before purchase GST; the system converts it to the stock/sale unit."}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">Stock &amp; Sale Unit *</span>
                <input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g. tab"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                {!isEdit && <span className="mt-1 block text-[11px] text-slate-500">For tablets, enter <b>tab</b>.</span>}
              </label>
              {!isEdit && (
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">Tabs / Units per {packLabel} *</span>
                  <input type="number" min="1" step="1" value={unitsPerPack} onChange={(e) => setUnitsPerPack(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
                </label>
              )}
              {isEdit ? (
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">MRP per {unit || "unit"} (₹) *</span>
                  <input type="number" min="0" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800" />
                </label>
              ) : (
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">{packLabel === "strip" ? "Strip MRP" : "Pack MRP"} (₹) *</span>
                  <input type="number" min="0" step="0.01" value={packMrp} onChange={(e) => setPackMrp(e.target.value)} placeholder={packLabel === "strip" ? "e.g. 120.00" : "e.g. 500.00"} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold" />
                </label>
              )}
              {!isEdit && (
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">{packLabel === "strip" ? "Supplier strip cost" : "Supplier pack cost"} before GST (₹)</span>
                  <input type="number" min="0" step="0.01" value={packPurchaseCost} onChange={(e) => setPackPurchaseCost(e.target.value)} placeholder="Optional · invoice rate before GST" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold" />
                  <span className="mt-1 block text-[11px] text-slate-500">Leave blank if unknown; Admin can add it later.</span>
                </label>
              )}
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">Incl. GST %</span>
                <input type="number" min="0" max="100" step="0.5" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">Min Stock ({unit || "unit"})</span>
                  <input type="number" min="0" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">Reorder ({unit || "unit"})</span>
                  <input type="number" min="0" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
                </label>
              </div>
            </div>
            {!isEdit && packSize >= 1 && Number.isFinite(packSize) && (
              <div className="rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-xs text-slate-700">
                <span className="font-extrabold">Per {unit || "unit"}:</span>{" "}
                MRP <b>₹{unitSellingPrice.toFixed(2)}</b> · Supplier cost{" "}
                {packPurchaseCost === "" ? <b className="text-amber-700">Not entered</b> : <b>₹{unitPurchaseCost.toFixed(2)}</b>}
                {unit.trim().toLowerCase() === "tab" && <span className="ml-1 text-slate-500">(all quantities are entered as tabs)</span>}
              </div>
            )}
          </section>
          <div className="flex flex-wrap gap-5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={trackBatch || trackExpiry} onChange={(e) => setTrackBatch(e.target.checked)} />
              Track Batch #
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={trackExpiry}
                onChange={(e) => {
                  setTrackExpiry(e.target.checked);
                  if (e.target.checked) setTrackBatch(true);
                }}
              />
              Track Expiry Date
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase text-slate-500">
                {isEdit ? "Stock Qty & Expiry Correction" : "Opening Stock (optional)"}
              </p>
              {isEdit && loadingDetails && <span className="text-[11px] text-slate-400">Loading stock &amp; batches...</span>}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  {isEdit ? `Stock Qty (${unit || "unit"})` : `Opening Qty (${unit || "unit"})`}
                </span>
                <input type="number" min="0" step={isDiscreteUnit(unit) ? "1" : "0.01"} value={initialStock} onChange={(e) => setInitialStock(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold" />
                <span className="mt-1 block text-[11px] text-slate-500">
                  {isEdit
                    ? `Current at location: ${originalLocQty} ${unit || "unit"}. Updating records an audit correction.`
                    : "Enter stock in the base unit, e.g. 1 strip of 10 = 10 tab."}
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">Location</span>
                <select
                  value={locationId}
                  onChange={(e) => (isEdit ? handleLocationChange(e.target.value) : setLocationId(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {locations.filter((l) => l.isActive).map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </label>

              {isEdit && batchesAtLocation.length > 0 && (
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold text-slate-600">Select Batch to Edit Expiry / Qty</span>
                  <select
                    value={selectedBatchId}
                    onChange={(e) => handleBatchSelect(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {batchesAtLocation.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchNumber} · Avail: {b.availableQuantity} {unit || "unit"} · Exp: {b.expiryDate || "No expiry"}
                      </option>
                    ))}
                    <option value="">+ Create new batch (when adding stock)</option>
                  </select>
                </label>
              )}

              {((isEdit && (selectedBatch || Number(initialStock) > originalLocQty || trackBatch || trackExpiry)) ||
                (!isEdit && Number(initialStock) > 0 && (trackBatch || trackExpiry))) && (
                <>
                  <label className="block">
                    <span className="mb-1 block text-xs font-bold text-slate-600">
                      Batch #{trackBatch || trackExpiry ? " *" : ""}
                    </span>
                    <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="e.g. BATCH-01" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
                  </label>
                  {(trackExpiry || selectedBatch?.expiryDate || expiryDate) && (
                    <label className="block">
                      <span className="mb-1 block text-xs font-bold text-slate-600">
                        Expiry Date{trackExpiry ? " *" : ""}
                      </span>
                      <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm" />
                    </label>
                  )}
                </>
              )}

              {isEdit && (
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold text-slate-600">Correction Reason (if changing Qty or Expiry)</span>
                  <input
                    value={stockReason}
                    onChange={(e) => setStockReason(e.target.value)}
                    placeholder="e.g. Wrong opening qty / expiry date entered earlier"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />
                </label>
              )}
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Description</span>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? "Saving..." : isEdit ? "Update Product & Stock" : "Create Product"}
          </button>
        </form>
      </div>
    </Modal>
  );
}

export function TransferModal({ products = [], locations = [], onClose, onSaved }) {
  const activeLocs = locations.filter((l) => l.isActive);
  const [productId, setProductId] = useState(products[0]?.id || "");
  const [fromLocationId, setFromLocationId] = useState(activeLocs[0]?.id || "");
  const [toLocationId, setToLocationId] = useState(activeLocs[1]?.id || "");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("Moved to clinic treatment room");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [idemKey] = useState(() => `trf-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!productId || !fromLocationId || !toLocationId) return setError("Select product and both locations.");
    if (fromLocationId === toLocationId) return setError("Source and destination locations must be different.");
    if (Number(quantity) <= 0) return setError("Quantity must be greater than 0.");
    setSaving(true);
    try {
      await inventoryApi.transferStock({
        productId,
        fromLocationId,
        toLocationId,
        quantity: Number(quantity),
        reason: reason.trim(),
        idempotencyKey: idemKey,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Stock transfer failed."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Transfer Stock">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">Transfer Stock Between Locations</h3>
            <p className="text-xs text-slate-500">Shift stock from Main Store to treatment rooms or pharmacy</p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-6">
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Product *</span>
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sellableStock ?? p.currentStock} {p.unit} avail)
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">From Location *</span>
              <select value={fromLocationId} onChange={(e) => setFromLocationId(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                {activeLocs.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">To Location *</span>
              <select value={toLocationId} onChange={(e) => setToLocationId(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                {activeLocs.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Quantity *</span>
            <input type="number" min="0.01" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Reason *</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? "Transferring..." : "Complete Stock Transfer"}
          </button>
        </form>
      </div>
    </Modal>
  );
}

export function ReceivePOModal({ po, locations = [], onClose, onSaved }) {
  const [detail, setDetail] = useState(null);
  const [locationId, setLocationId] = useState(po?.location?.id || locations.find((l) => l.isDefault)?.id || "");
  const [receivedDate, setReceivedDate] = useState(() => dateKey(new Date()));
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [idemKey] = useState(() => `grn-emp-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const isDiscreteUnit = (value) => ["tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules"].includes(String(value || "").trim().toLowerCase());

  useEffect(() => {
    if (!po?.id) return;
    let cancelled = false;
    inventoryApi
      .getPurchaseOrder(po.id)
      .then((res) => {
        if (cancelled) return;
        const p = res.purchaseOrder;
        setDetail(p);
        setRows(
          (p.items || [])
            .filter((it) => it.pendingQuantity > 0)
            .map((it) => ({
              poItemId: it.id,
              productName: it.productName,
              productCode: it.productCode,
              unit: it.unit,
              pendingQuantity: it.pendingQuantity,
              trackBatch: it.trackBatch,
              trackExpiry: it.trackExpiry,
              receivedQuantity: String(it.pendingQuantity),
              damagedQuantity: "0",
              batchNumber: "",
              manufacturingDate: "",
              expiryDate: "",
            })),
        );
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load purchase order details."));
      });
    return () => {
      cancelled = true;
    };
  }, [po?.id]);

  const updateRow = (idx, field, value) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const items = rows
      .filter((r) => Number(r.receivedQuantity || 0) > 0 || Number(r.damagedQuantity || 0) > 0)
      .map((r) => ({
        poItemId: r.poItemId,
        receivedQuantity: Number(r.receivedQuantity || 0),
        damagedQuantity: Number(r.damagedQuantity || 0),
        batchNumber: r.batchNumber.trim() || undefined,
        manufacturingDate: r.manufacturingDate || undefined,
        expiryDate: r.expiryDate || undefined,
      }));
    if (!items.length) return setError("Enter received or damaged quantity for at least one item.");
    setSaving(true);
    try {
      await inventoryApi.createGoodsReceipt({
        purchaseOrderId: po.id,
        locationId: locationId || undefined,
        receivedDate,
        invoiceNumber: invoiceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        idempotencyKey: idemKey,
        items,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Could not record stock inward."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Receive Stock (PO Inward)">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between border-b border-slate-100 bg-emerald-50/70 px-6 py-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">{po.poNumber}</p>
            <h3 className="text-lg font-extrabold text-slate-900">Receive Purchased Stock</h3>
            <p className="text-xs text-slate-500">Supplier: {po.supplier?.name || "—"}</p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 overflow-y-auto p-6">
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Location</span>
              <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                {locations.filter((l) => l.isActive).map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Received Date</span>
              <input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Supplier Challan / Inv #</span>
              <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="Optional" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
          </div>

          {!detail ? (
            <p className="py-6 text-center text-xs text-slate-500">Loading order items...</p>
          ) : !rows.length ? (
            <p className="py-6 text-center text-xs text-slate-500">No pending items left to receive on this PO.</p>
          ) : (
            <div className="space-y-3">
              {rows.map((r, idx) => (
                <div key={r.poItemId} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-extrabold text-slate-800">{r.productName}</p>
                      <p className="text-[11px] text-slate-400">{r.productCode} · Pending: {r.pendingQuantity} {r.unit}</p>
                    </div>
                  </div>
                  <div className="grid gap-2 grid-cols-2 sm:grid-cols-5">
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Good Qty</span>
                      <input type="number" min="0" max={r.pendingQuantity} step={isDiscreteUnit(r.unit) ? "1" : "0.01"} value={r.receivedQuantity} onChange={(e) => updateRow(idx, "receivedQuantity", e.target.value)} className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-bold" />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Damaged</span>
                      <input type="number" min="0" max={r.pendingQuantity} step={isDiscreteUnit(r.unit) ? "1" : "0.01"} value={r.damagedQuantity} onChange={(e) => updateRow(idx, "damagedQuantity", e.target.value)} className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-sm" />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Batch #{r.trackBatch ? " *" : ""}</span>
                      <input value={r.batchNumber} onChange={(e) => updateRow(idx, "batchNumber", e.target.value)} placeholder="Batch" className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Mfg Date</span>
                      <input type="date" value={r.manufacturingDate} onChange={(e) => updateRow(idx, "manufacturingDate", e.target.value)} className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs" />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Expiry{r.trackExpiry ? " *" : ""}</span>
                      <input type="date" value={r.expiryDate} onChange={(e) => updateRow(idx, "expiryDate", e.target.value)} className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs" />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery notes (optional)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />

          <button
            type="submit"
            disabled={saving || !rows.length}
            className="w-full cursor-pointer rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? "Recording Inward..." : "Record Goods Receipt (Stock Inward)"}
          </button>
        </form>
      </div>
    </Modal>
  );
}

export function EditBatchModal({ batch, onClose, onSaved }) {
  const [batchNumber, setBatchNumber] = useState(batch?.batchNumber || "");
  const [manufacturingDate, setManufacturingDate] = useState(batch?.manufacturingDate || "");
  const [expiryDate, setExpiryDate] = useState(batch?.expiryDate || "");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!batchNumber.trim()) return setError("Batch number is required.");
    if (manufacturingDate && expiryDate && expiryDate < manufacturingDate) {
      return setError("Expiry date cannot be earlier than manufacturing date.");
    }
    setSaving(true);
    try {
      await inventoryApi.updateBatch(batch.id, {
        batchNumber: batchNumber.trim(),
        manufacturingDate: manufacturingDate || null,
        expiryDate: expiryDate || null,
        reason: reason.trim() || "Batch / expiry corrected by staff",
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to update batch."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} label="Edit Batch & Expiry">
      <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">Edit Batch &amp; Expiry</h3>
            <p className="text-xs text-slate-500">
              {batch.product?.name} · {batch.location?.name || "Main Store"} · Avail: <b>{batch.availableQuantity} {batch.product?.unit}</b>
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-6">
          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Batch # *</span>
            <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono font-bold outline-none focus:border-indigo-400" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Manufacturing Date</span>
              <input type="date" value={manufacturingDate} onChange={(e) => setManufacturingDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">Expiry Date</span>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Correction Reason</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong expiry date entered" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="submit" disabled={saving} className="cursor-pointer rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? "Saving..." : "Save Batch"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
