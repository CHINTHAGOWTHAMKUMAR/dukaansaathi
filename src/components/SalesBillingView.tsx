import React, { useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  Search,
  Printer,
  Trash2,
  CheckCircle2,
  Receipt,
  AlertTriangle,
} from 'lucide-react';
import { api, ApiError, enqueueOfflineTransaction } from '../lib/api';
import { formatCurrency, TRANSLATIONS } from '../i18n';
import type {
  LanguageCode,
  PaymentMethod,
  Product,
  ShopSnapshot,
  Transaction,
} from '../types';

interface SalesBillingViewProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  isOnline: boolean;
  onSnapshotUpdate: (snapshot: ShopSnapshot) => void;
  onOfflineQueued: () => void;
}

interface CartItem {
  productId: string | null;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export const SalesBillingView: React.FC<SalesBillingViewProps> = ({
  snapshot,
  language,
  isOnline,
  onSnapshotUpdate,
  onOfflineQueued,
}) => {
  const t = TRANSLATIONS[language];
  const currency = shopCurrency(snapshot);

  const [productQuery, setProductQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [customPrice, setCustomPrice] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customerId, setCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [notes, setNotes] = useState('');

  const [txFilter, setTxFilter] = useState<'all' | 'sale' | 'udhar_sale' | 'repayment' | 'expense' | 'voice'>('all');
  const [txSearch, setTxSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [duplicateTx, setDuplicateTx] = useState<Transaction | null>(null);
  const [invoiceModalTx, setInvoiceModalTx] = useState<Transaction | null>(null);

  function shopCurrency(s: ShopSnapshot) {
    return s.shop.currency || 'INR';
  }

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return snapshot.products;
    return snapshot.products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.nameTe.toLowerCase().includes(q) ||
        p.nameHi.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [snapshot.products, productQuery]);

  const cartTotal = useMemo(
    () =>
      Math.round(
        cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) * 100
      ) / 100,
    [cart]
  );

  const addProductToCart = (prod: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === prod.id);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          quantity: 1,
          unit: prod.unit,
          unitPrice: prod.sellingPrice,
        },
      ];
    });
  };

  const addCustomLineItem = () => {
    const qty = Number(customQty) || 0;
    const price = Number(customPrice) || 0;
    if (!customName.trim() || qty <= 0 || price <= 0) {
      setError('Enter item name, positive quantity, and unit price.');
      return;
    }
    setError(null);
    setCart((prev) => [
      ...prev,
      {
        productId: null,
        productName: customName.trim(),
        quantity: qty,
        unit: 'pcs',
        unitPrice: price,
      },
    ]);
    setCustomName('');
    setCustomQty('1');
    setCustomPrice('');
  };

  const updateCartQty = (idx: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c, i) =>
          i === idx ? { ...c, quantity: Math.max(0, Math.round((c.quantity + delta) * 100) / 100) } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const submitBill = async (allowDuplicate = false) => {
    if (cart.length === 0) {
      setError('Add at least one item to generate a bill.');
      return;
    }
    const txType = paymentMethod === 'credit' ? 'udhar_sale' : 'sale';
    if (txType === 'udhar_sale' && !customerId && !customerName.trim()) {
      setError('Select or enter a customer name for Udhar credit billing.');
      return;
    }

    const payload = {
      type: txType as 'sale' | 'udhar_sale',
      customerId: customerId || null,
      customerName: customerName.trim(),
      paymentMethod,
      notes,
      source: 'manual' as const,
      language,
      totalAmount: cartTotal,
      allowDuplicate,
      items: cart.map((c) => ({
        productId: c.productId,
        productName: c.productName,
        quantity: c.quantity,
        unit: c.unit,
        unitPrice: c.unitPrice,
      })),
    };

    if (!isOnline) {
      enqueueOfflineTransaction(snapshot.shop.id, payload);
      onOfflineQueued();
      setCart([]);
      setNotes('');
      setStatusMsg('Saved offline! Will sync automatically when internet returns.');
      return;
    }

    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.createTransaction(payload);
      onSnapshotUpdate(res.snapshot);
      setCart([]);
      setNotes('');
      setCustomerId('');
      setCustomerName('');
      setDuplicateTx(null);
      setInvoiceModalTx(res.transaction);
      setStatusMsg(
        `Saved ${res.transaction.invoiceNumber} (${formatCurrency(res.transaction.totalAmount, currency)})`
      );
    } catch (err) {
      if (err instanceof ApiError && err.duplicateDetected && err.existingTransaction) {
        setDuplicateTx(err.existingTransaction);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to create bill.');
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return snapshot.transactions.filter((tx) => {
      if (txFilter === 'voice' && tx.source !== 'voice') return false;
      if (txFilter !== 'all' && txFilter !== 'voice' && tx.type !== txFilter) return false;
      if (!q) return true;
      return (
        tx.invoiceNumber.toLowerCase().includes(q) ||
        tx.customerName.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [snapshot.transactions, txFilter, txSearch]);

  const handleDeleteTx = async (txId: string) => {
    try {
      const res = await api.deleteTransaction(txId);
      onSnapshotUpdate(res.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete transaction.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Product Quick Picker */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Quick POS Billing</h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Search products (EN / TE / HI)..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
            {filteredProducts.map((prod) => (
              <button
                key={prod.id}
                type="button"
                onClick={() => addProductToCart(prod)}
                className="p-3 rounded-xl border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 text-left transition-colors flex flex-col justify-between min-h-[84px]"
              >
                <div className="text-xs font-semibold text-slate-900 line-clamp-2">
                  {language === 'te' && prod.nameTe
                    ? prod.nameTe
                    : language === 'hi' && prod.nameHi
                    ? prod.nameHi
                    : prod.name}
                </div>
                <div className="mt-2 flex items-center justify-between gap-1 text-xs">
                  <span className="font-mono font-bold text-teal-800">
                    {formatCurrency(prod.sellingPrice, currency)}/{prod.unit}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {prod.stockQty} {prod.unit}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Ad-hoc item */}
          <div className="pt-3 border-t border-slate-100">
            <div className="text-xs font-medium text-slate-600 mb-2">Add Unlisted Item</div>
            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Item name"
                className="col-span-5 h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
              <input
                type="number"
                value={customQty}
                onChange={(e) => setCustomQty(e.target.value)}
                placeholder="Qty"
                className="col-span-2 h-10 px-2 rounded-xl border border-slate-200 text-xs font-mono"
              />
              <input
                type="number"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="₹ Price"
                className="col-span-3 h-10 px-2 rounded-xl border border-slate-200 text-xs font-mono"
              />
              <button
                type="button"
                onClick={addCustomLineItem}
                className="col-span-2 h-10 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Right: Current Bill Cart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-teal-700" />
                Current Bill
              </h3>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-slate-500 hover:text-red-600"
                >
                  Clear
                </button>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            {statusMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {statusMsg}
              </div>
            )}

            {cart.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                Tap products on the left to build a bill.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[210px] overflow-y-auto">
                {cart.map((item, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.productName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {formatCurrency(item.unitPrice, currency)} / {item.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(idx, -1)}
                        className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-mono font-semibold w-8 text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(idx, 1)}
                        className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-mono font-bold text-slate-900 w-16 text-right">
                        {formatCurrency(item.quantity * item.unitPrice, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {(['cash', 'upi', 'credit'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2 text-xs font-medium rounded-lg capitalize transition-colors ${
                    paymentMethod === m
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {m === 'credit' ? 'Udhar' : m.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={customerId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setCustomerId(cid);
                  const c = snapshot.customers.find((x) => x.id === cid);
                  setCustomerName(c ? c.name : '');
                }}
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Walk-in / Select Customer</option>
                {snapshot.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({formatCurrency(c.udharBalance, currency)})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerId('');
                  setCustomerName(e.target.value);
                }}
                placeholder="Or type customer name"
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-sm font-medium text-slate-600">Total Bill</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {formatCurrency(cartTotal, currency)}
              </span>
            </div>

            {duplicateTx && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-2">
                <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Duplicate bill detected ({duplicateTx.invoiceNumber})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => submitBill(true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-700 text-white font-medium"
                  >
                    Save Anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicateTx(null)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={saving || cart.length === 0}
              onClick={() => submitBill(false)}
              className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-sm font-medium flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving Bill...' : 'Complete Bill & Generate Invoice'}
            </button>
          </div>
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-slate-900">
            Searchable Transaction History
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
              {(
                [
                  ['all', 'All'],
                  ['sale', 'Sales'],
                  ['udhar_sale', 'Udhar'],
                  ['repayment', 'Repayments'],
                  ['expense', 'Expenses'],
                  ['voice', 'Voice'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTxFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
                    txFilter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search invoice, item, customer..."
                className="h-9 pl-8 pr-3 rounded-xl border border-slate-200 text-xs w-52"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <th className="py-2.5 pr-4">Invoice</th>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-4">Details</th>
                <th className="py-2.5 pr-4">Customer / Mode</th>
                <th className="py-2.5 pr-4 text-right">Amount</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {tx.invoiceNumber}
                  </td>
                  <td className="py-3 pr-4 text-slate-500 whitespace-nowrap font-mono">
                    {tx.transactionDate}
                  </td>
                  <td className="py-3 pr-4 text-slate-800 max-w-xs">
                    <div className="truncate font-medium">
                      {tx.items.length > 0
                        ? tx.items.map((i) => `${i.productName} × ${i.quantity}${i.unit}`).join(', ')
                        : tx.category || tx.type}
                    </div>
                    {tx.transcript && (
                      <div className="text-[11px] text-slate-400 truncate">Voice: “{tx.transcript}”</div>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">
                    {tx.customerName || 'Walk-in'} · <span className="uppercase">{tx.paymentMethod}</span>
                  </td>
                  <td
                    className={`py-3 pr-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                      tx.type === 'expense'
                        ? 'text-red-700'
                        : tx.type === 'udhar_sale'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {tx.type === 'expense' ? '-' : '+'}
                    {formatCurrency(tx.totalAmount, currency)}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {(tx.type === 'sale' || tx.type === 'udhar_sale') && (
                        <button
                          type="button"
                          onClick={() => setInvoiceModalTx(tx)}
                          title="View & Print Invoice"
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteTx(tx.id)}
                        title="Delete & Reverse Stock/Balance"
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-slate-500 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No matching transactions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Invoice Modal */}
      {invoiceModalTx && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="text-center border-b border-slate-200 pb-4">
              <div className="font-display text-lg font-bold text-slate-900">
                {snapshot.shop.name}
              </div>
              {snapshot.shop.address && (
                <div className="text-xs text-slate-500 mt-0.5">{snapshot.shop.address}</div>
              )}
              <div className="text-xs text-slate-500 mt-0.5">
                Ph: {snapshot.shop.phone}
                {snapshot.shop.gstNumber ? ` · GSTIN: ${snapshot.shop.gstNumber}` : ''}
              </div>
            </div>

            <div className="flex justify-between text-xs text-slate-600">
              <div>
                <div>
                  Invoice: <span className="font-mono font-semibold text-slate-900">{invoiceModalTx.invoiceNumber}</span>
                </div>
                <div>Customer: {invoiceModalTx.customerName || 'Walk-in'}</div>
              </div>
              <div className="text-right">
                <div className="font-mono">{invoiceModalTx.transactionDate}</div>
                <div className="uppercase">{invoiceModalTx.paymentMethod}</div>
              </div>
            </div>

            <div className="border-y border-slate-200 py-3 divide-y divide-slate-100 text-xs">
              {invoiceModalTx.items.length > 0 ? (
                invoiceModalTx.items.map((item) => (
                  <div key={item.id} className="py-1.5 flex justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900">{item.productName}</div>
                      <div className="text-slate-500 font-mono">
                        {item.quantity} {item.unit} × {formatCurrency(item.unitPrice, currency)}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-slate-900">
                      {formatCurrency(item.lineTotal, currency)}
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-2 flex justify-between">
                  <span>{invoiceModalTx.category || 'Counter Sale'}</span>
                  <span className="font-mono font-semibold">
                    {formatCurrency(invoiceModalTx.totalAmount, currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center text-base font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(invoiceModalTx.totalAmount, currency)}
              </span>
            </div>

            {snapshot.shop.upiId && (
              <div className="text-center text-xs text-slate-500">
                UPI ID: <span className="font-mono text-slate-800">{snapshot.shop.upiId}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 h-11 rounded-xl bg-slate-900 text-white text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                {t.actions.printInvoice}
              </button>
              <button
                type="button"
                onClick={() => setInvoiceModalTx(null)}
                className="h-11 px-4 rounded-xl border border-slate-200 text-xs font-medium text-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
