import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  IndianRupee,
  MessageSquare,
  Check,
  Copy,
  History,
} from 'lucide-react';
import { api, enqueueOfflineTransaction } from '../lib/api';
import { formatCurrency, TRANSLATIONS } from '../i18n';
import type { Customer, LanguageCode, PaymentMethod, ShopSnapshot } from '../types';

interface CustomersUdharViewProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  isOnline: boolean;
  onSnapshotUpdate: (snapshot: ShopSnapshot) => void;
  onOfflineQueued: () => void;
}

export const CustomersUdharView: React.FC<CustomersUdharViewProps> = ({
  snapshot,
  language,
  isOnline,
  onSnapshotUpdate,
  onOfflineQueued,
}) => {
  const t = TRANSLATIONS[language];
  const currency = snapshot.shop.currency || 'INR';

  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [actionMode, setActionMode] = useState<'repayment' | 'udhar_sale' | null>(null);
  const [amount, setAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [snapshot.customers, search]);

  const customerTransactions = useMemo(() => {
    if (!selectedCustomer) return [];
    return snapshot.transactions.filter((tx) => tx.customerId === selectedCustomer.id);
  }, [snapshot.transactions, selectedCustomer]);

  const handleSaveNewCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await api.upsertCustomer({
        name: newName,
        phone: newPhone,
        address: newAddress,
      });
      onSnapshotUpdate(res.snapshot);
      setShowAddCustomer(false);
      setNewName('');
      setNewPhone('');
      setNewAddress('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordUdharOrRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !actionMode) return;
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) {
      setError('Enter a valid positive amount.');
      return;
    }

    const payload = {
      type: actionMode,
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      paymentMethod: actionMode === 'udhar_sale' ? ('credit' as PaymentMethod) : payMethod,
      totalAmount: val,
      notes: notes || (actionMode === 'repayment' ? 'Udhar payment received' : 'Credit purchase'),
      source: 'manual' as const,
      language,
    };

    if (!isOnline) {
      enqueueOfflineTransaction(snapshot.shop.id, payload);
      onOfflineQueued();
      setActionMode(null);
      setAmount('');
      setNotes('');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await api.createTransaction(payload);
      onSnapshotUpdate(res.snapshot);
      const refreshed = res.snapshot.customers.find((c) => c.id === selectedCustomer.id) || null;
      setSelectedCustomer(refreshed);
      setActionMode(null);
      setAmount('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Udhar balance.');
    } finally {
      setSaving(false);
    }
  };

  const buildReminderText = (c: Customer) => {
    const bal = formatCurrency(c.udharBalance, currency);
    if (language === 'te') {
      return `నమస్కారం ${c.name} గారు, ${snapshot.shop.name} వద్ద మీ బకాయి ఉధార్ మొత్తం ${bal}. దయచేసి వీలైనప్పుడు చెల్లించండి. ధన్యవాదాలు.`;
    }
    if (language === 'hi') {
      return `नमस्ते ${c.name} जी, ${snapshot.shop.name} पर आपका बकाया उधार ${bal} है। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद।`;
    }
    return `Namaste ${c.name}, gentle reminder from ${snapshot.shop.name}: your pending Udhar balance is ${bal}. Please settle at your convenience. Thank you.`;
  };

  const handleCopyReminder = async (c: Customer) => {
    const text = buildReminderText(c);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard permission issues
    }
    try {
      const res = await api.markReminderSent(c.id);
      onSnapshotUpdate(res.snapshot);
    } catch {
      // Non-blocking
    }
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">{t.nav.udhar}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Total Pending Udhar:{' '}
            <span className="font-mono font-bold text-amber-700">
              {formatCurrency(snapshot.dashboard.totalOutstandingUdhar, currency)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer..."
              className="h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs w-48"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAddCustomer(true)}
            className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            {t.actions.addCustomer}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Customer Directory */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filteredCustomers.map((c) => {
            const isSelected = selectedCustomer?.id === c.id;
            return (
              <div
                key={c.id}
                onClick={() => setSelectedCustomer(c)}
                className={`p-4 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900">{c.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {c.phone || 'No phone'} {c.address ? `· ${c.address}` : ''}
                  </div>
                  {c.lastReminderAt && (
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Last reminded: {new Date(c.lastReminderAt).toLocaleDateString('en-IN')}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <div className="text-right mr-1">
                    <div
                      className={`text-base font-bold font-mono tabular-nums ${
                        c.udharBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatCurrency(c.udharBalance, currency)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {c.udharBalance > 0 ? 'Pending' : 'Settled'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCustomer(c);
                      setActionMode('repayment');
                      setAmount('');
                    }}
                    className="h-9 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium whitespace-nowrap"
                  >
                    + Payment
                  </button>
                  {c.udharBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopyReminder(c)}
                      title="Copy Payment Reminder"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs inline-flex items-center gap-1"
                    >
                      {copiedId === c.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Remind</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filteredCustomers.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-400">
              No customers found. Add a customer to track Udhar credit.
            </div>
          )}
        </div>

        {/* Right: Customer Detail & Ledger */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          {selectedCustomer ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {selectedCustomer.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedCustomer.phone || 'No phone'} · {selectedCustomer.address || 'Local customer'}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Balance</div>
                  <div className="text-xl font-bold font-mono text-amber-700">
                    {formatCurrency(selectedCustomer.udharBalance, currency)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('repayment');
                    setAmount('');
                  }}
                  className="h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  Receive Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('udhar_sale');
                    setAmount('');
                  }}
                  className="h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  Add Udhar Credit
                </button>
              </div>

              {selectedCustomer.udharBalance > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Localized Reminder Preview ({language.toUpperCase()})
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {buildReminderText(selectedCustomer)}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyReminder(selectedCustomer)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === selectedCustomer.id ? 'Copied to clipboard!' : 'Copy Reminder Message'}
                  </button>
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Customer Ledger History
                </h4>
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {customerTransactions.map((tx) => (
                    <div key={tx.id} className="py-2 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-medium text-slate-800">
                          {tx.type === 'repayment'
                            ? 'Payment Received'
                            : tx.items.length > 0
                            ? tx.items.map((i) => i.productName).join(', ')
                            : 'Credit Sale'}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {tx.transactionDate} · {tx.invoiceNumber}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold ${
                          tx.type === 'repayment' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {tx.type === 'repayment' ? '-' : '+'}
                        {formatCurrency(tx.totalAmount, currency)}
                      </span>
                    </div>
                  ))}
                  {customerTransactions.length === 0 && (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      No transactions recorded for this customer yet.
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-slate-400">
              Select a customer from the left to view their Udhar ledger, record repayments, or send a reminder.
            </div>
          )}
        </div>
      </div>

      {/* Record Repayment / Udhar Modal */}
      {actionMode && selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordUdharOrRepayment}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              {actionMode === 'repayment'
                ? `Receive Payment from ${selectedCustomer.name}`
                : `Add Udhar Credit for ${selectedCustomer.name}`}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                step="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 200"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-base font-mono"
              />
            </div>
            {actionMode === 'repayment' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionMode(null)}
                className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-medium"
              >
                {t.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-teal-700 text-white text-xs font-medium"
              >
                {saving ? 'Saving...' : t.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewCustomer}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              {t.actions.addCustomer}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address / Street</label>
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddCustomer(false)}
                className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-medium"
              >
                {t.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-teal-700 text-white text-xs font-medium"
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
