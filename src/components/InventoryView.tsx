import React, { useMemo, useState } from 'react';
import { Plus, Search, AlertTriangle, Edit3, Trash2, PackagePlus } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, TRANSLATIONS } from '../i18n';
import type { LanguageCode, Product, ShopSnapshot } from '../types';

interface InventoryViewProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  onSnapshotUpdate: (snapshot: ShopSnapshot) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  snapshot,
  language,
  onSnapshotUpdate,
}) => {
  const t = TRANSLATIONS[language];
  const currency = snapshot.shop.currency || 'INR';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.products.filter((p) => {
      if (lowStockOnly && p.stockQty > p.lowStockThreshold) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameTe.toLowerCase().includes(q) ||
        p.nameHi.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [snapshot.products, search, categoryFilter, lowStockOnly]);

  const handleAdjustStock = async (productId: string, delta: number) => {
    try {
      const res = await api.adjustStock(productId, delta);
      onSnapshotUpdate(res.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock update failed.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.upsertProduct({
        id: editing.id,
        name: editing.name || '',
        nameTe: editing.nameTe || '',
        nameHi: editing.nameHi || '',
        sku: editing.sku || '',
        category: editing.category || snapshot.shop.categories[0] || 'General',
        unit: editing.unit || 'kg',
        sellingPrice: Number(editing.sellingPrice) || 0,
        costPrice: Number(editing.costPrice) || 0,
        stockQty: Number(editing.stockQty) || 0,
        lowStockThreshold: Number(editing.lowStockThreshold) || 5,
      });
      onSnapshotUpdate(res.snapshot);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.deleteProduct(id);
      onSnapshotUpdate(res.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">{t.nav.inventory}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {snapshot.products.length} products ·{' '}
            {snapshot.products.filter((p) => p.stockQty <= p.lowStockThreshold).length} low stock
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs w-48"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="all">All Categories</option>
            {snapshot.shop.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`h-10 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
              lowStockOnly
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            Low Stock Only
          </button>

          <button
            type="button"
            onClick={() =>
              setEditing({
                name: '',
                nameTe: '',
                nameHi: '',
                category: snapshot.shop.categories[0] || 'General',
                unit: 'kg',
                sellingPrice: 50,
                costPrice: 40,
                stockQty: 20,
                lowStockThreshold: 5,
              })
            }
            className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <PackagePlus className="w-4 h-4" />
            {t.actions.addProduct}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Quick Restock</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredProducts.map((p) => {
                const isLow = p.stockQty <= p.lowStockThreshold;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      {(p.nameTe || p.nameHi) && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {[p.nameTe, p.nameHi].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{p.category}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(p.sellingPrice, currency)}/{p.unit}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          isLow ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {p.stockQty} {p.unit}
                      </span>
                      {isLow && (
                        <div className="text-[10px] text-amber-700 font-medium">
                          Low (≤ {p.lowStockThreshold})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(p.id, 5)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-teal-50 hover:border-teal-300 text-[11px] font-mono font-medium"
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(p.id, 10)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-teal-50 hover:border-teal-300 text-[11px] font-mono font-medium"
                        >
                          +10
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing(p)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-slate-500 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No matching products found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              {editing.id ? 'Edit Product' : 'Add New Product'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Name (English)
                </label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telugu Name (తెలుగు)
                </label>
                <input
                  type="text"
                  value={editing.nameTe || ''}
                  onChange={(e) => setEditing({ ...editing, nameTe: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hindi Name (हिन्दी)
                </label>
                <input
                  type="text"
                  value={editing.nameHi || ''}
                  onChange={(e) => setEditing({ ...editing, nameHi: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={editing.category || ''}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {snapshot.shop.categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                <select
                  value={editing.unit || 'kg'}
                  onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">L</option>
                  <option value="ml">ml</option>
                  <option value="pkt">pkt</option>
                  <option value="pcs">pcs</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Selling Price (₹)
                </label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={editing.sellingPrice ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, sellingPrice: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cost Price (₹)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={editing.costPrice ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, costPrice: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Stock Qty
                </label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={editing.stockQty ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, stockQty: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Low Stock Alert Threshold
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={editing.lowStockThreshold ?? 5}
                  onChange={(e) =>
                    setEditing({ ...editing, lowStockThreshold: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-medium text-slate-700"
              >
                {t.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
              >
                {saving ? 'Saving...' : t.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
