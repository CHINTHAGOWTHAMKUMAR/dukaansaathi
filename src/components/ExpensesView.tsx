import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Receipt } from 'lucide-react';
import { api, enqueueOfflineTransaction } from '../lib/api';
import { formatCurrency, TRANSLATIONS } from '../i18n';
import type { LanguageCode, PaymentMethod, ShopSnapshot } from '../types';

interface ExpensesViewProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  isOnline: boolean;
  onSnapshotUpdate: (snapshot: ShopSnapshot) => void;
  onOfflineQueued: () => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  snapshot,
  language,
  isOnline,
  onSnapshotUpdate,
  onOfflineQueued,
}) => {
  const t = TRANSLATIONS[language];
  const currency = snapshot.shop.currency || 'INR';

  const [category, setCategory] = useState(snapshot.shop.expenseCategories[0] || 'Electricity');
  const [amount, setAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const expenses = useMemo(
    () => snapshot.transactions.filter((tx) => tx.type === 'expense'),
    [snapshot.transactions]
  );

  const totalExpenses = useMemo(
    () => expenses.reduce((s, e) => s + e.totalAmount, 0),
    [expenses]
  );

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      const cat = e.category || 'Other';
      map.set(cat, (map.get(cat) || 0) + e.totalAmount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) {
      setError('Enter a valid expense amount greater than zero.');
      return;
    }

    const payload = {
      type: 'expense' as const,
      category,
      paymentMethod: payMethod,
      totalAmount: val,
      notes,
      transactionDate: date,
      source: 'manual' as const,
      language,
      allowDuplicate: true,
    };

    if (!isOnline) {
      enqueueOfflineTransaction(snapshot.shop.id, payload);
      onOfflineQueued();
      setAmount('');
      setNotes('');
      setStatusMsg('Expense saved offline and queued for sync.');
      return;
    }

    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.createTransaction(payload);
      onSnapshotUpdate(res.snapshot);
      setAmount('');
      setNotes('');
      setStatusMsg(`Recorded ${formatCurrency(val, currency)} under ${category}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.deleteTransaction(id);
      onSnapshotUpdate(res.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Add Expense Form */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit">
        <h2 className="font-display text-lg font-bold text-slate-900">{t.actions.addExpense}</h2>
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

        <form onSubmit={handleAddExpense} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {snapshot.shop.expenseCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 300"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Monthly electricity bill"
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Recording...' : t.actions.addExpense}
          </button>
        </form>
      </div>

      {/* Expense Breakdown & List */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900">
              Expense Breakdown
            </h3>
            <span className="font-mono font-bold text-slate-900">
              Total: {formatCurrency(totalExpenses, currency)}
            </span>
          </div>
          <div className="space-y-2.5">
            {byCategory.map(([cat, amt]) => {
              const pct = totalExpenses > 0 ? Math.round((amt / totalExpenses) * 100) : 0;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{cat}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatCurrency(amt, currency)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {byCategory.length === 0 && (
              <p className="text-xs text-slate-400">No expenses recorded yet.</p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-slate-600" />
            Recent Expenses
          </h3>
          <div className="divide-y divide-slate-100">
            {expenses.map((exp) => (
              <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-slate-900">{exp.category}</div>
                  <div className="text-xs text-slate-500">
                    {exp.transactionDate} · {exp.paymentMethod.toUpperCase()}
                    {exp.notes ? ` · ${exp.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold font-mono text-red-700">
                    -{formatCurrency(exp.totalAmount, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(exp.id)}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {expenses.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-400">No expenses logged yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
