import React from 'react';
import {
  Mic,
  Plus,
  Receipt,
  IndianRupee,
  AlertTriangle,
  ArrowUpRight,
  Wallet,
  Package,
} from 'lucide-react';
import { formatCurrency, TRANSLATIONS } from '../i18n';
import type { LanguageCode, ShopSnapshot } from '../types';

export type AppSection =
  | 'dashboard'
  | 'voice'
  | 'sales'
  | 'inventory'
  | 'udhar'
  | 'expenses'
  | 'reports'
  | 'settings';

interface DashboardViewProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  onNavigate: (section: AppSection) => void;
  onOpenVoiceModal: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  snapshot,
  language,
  onNavigate,
  onOpenVoiceModal,
}) => {
  const t = TRANSLATIONS[language];
  const { dashboard, products, transactions, shop, voiceLogs } = snapshot;
  const currency = shop.currency || 'INR';

  const lowStockProducts = products.filter((p) => p.stockQty <= p.lowStockThreshold);
  const maxChartVal = Math.max(
    500,
    ...dashboard.dailyTrend.map((d) => Math.max(d.sales, d.expenses))
  );

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            {shop.name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {shop.ownerName} · {shop.address || 'Retail Shop Dashboard'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenVoiceModal}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            {t.actions.speakNow}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sales')}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t.actions.newBill}
          </button>
        </div>
      </div>

      {/* 4 Key KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.todaySales}</div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {formatCurrency(dashboard.todaySales, currency)}
          </div>
          <div className="mt-2 text-xs text-teal-700 font-medium">
            Repayments: {formatCurrency(dashboard.todayRepayments, currency)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.estimatedProfit}</div>
          <div
            className={`mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums ${
              dashboard.estimatedProfitToday >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatCurrency(dashboard.estimatedProfitToday, currency)}
          </div>
          <div className="mt-2 text-xs text-slate-500">After today&apos;s expenses</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.todayExpenses}</div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {formatCurrency(dashboard.todayExpenses, currency)}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="mt-2 text-xs font-medium text-slate-700 hover:text-teal-700 inline-flex items-center gap-1"
          >
            {t.actions.addExpense}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.pendingUdhar}</div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-amber-700 font-mono tabular-nums">
            {formatCurrency(dashboard.totalOutstandingUdhar, currency)}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('udhar')}
            className="mt-2 text-xs font-medium text-slate-700 hover:text-teal-700 inline-flex items-center gap-1"
          >
            {t.actions.receiveUdhar}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 7-Day Sales vs Expenses Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {t.dashboard.sevenDayTrend}
              </h2>
              <p className="text-xs text-slate-500">Daily revenue vs operating expenses</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-600" />
                Sales
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                Expenses
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-2 sm:gap-3 pt-4 border-b border-slate-100 pb-2">
            {dashboard.dailyTrend.map((day) => {
              const salesPct = Math.round((day.sales / maxChartVal) * 100);
              const expPct = Math.round((day.expenses / maxChartVal) * 100);
              return (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-1 h-40">
                    <div
                      title={`Sales: ${formatCurrency(day.sales, currency)}`}
                      style={{ height: `${Math.max(day.sales > 0 ? 6 : 2, salesPct)}%` }}
                      className="w-3 sm:w-5 rounded-t-md bg-teal-600 transition-all"
                    />
                    <div
                      title={`Expenses: ${formatCurrency(day.expenses, currency)}`}
                      style={{ height: `${Math.max(day.expenses > 0 ? 6 : 0, expPct)}%` }}
                      className="w-2 sm:w-3 rounded-t-md bg-amber-500 transition-all"
                    />
                  </div>
                  <div className="text-[11px] font-medium text-slate-600">{day.label}</div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-left"
            >
              <Receipt className="w-4 h-4 text-teal-700 mb-1" />
              <div className="font-semibold text-slate-900">{t.actions.newBill}</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-left"
            >
              <Package className="w-4 h-4 text-slate-700 mb-1" />
              <div className="font-semibold text-slate-900">
                {dashboard.totalProducts} Items
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-left"
            >
              <IndianRupee className="w-4 h-4 text-emerald-700 mb-1" />
              <div className="font-semibold text-slate-900">{t.nav.reports}</div>
            </button>
          </div>
        </div>

        {/* Low Stock Watchlist */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              {t.dashboard.lowStockAlerts} ({lowStockProducts.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Manage Stock
            </button>
          </div>

          {lowStockProducts.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-sm text-slate-500">
              {t.dashboard.allStockHealthy}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {lowStockProducts.slice(0, 6).map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {language === 'te' && item.nameTe
                        ? `${item.nameTe} (${item.name})`
                        : language === 'hi' && item.nameHi
                        ? `${item.nameHi} (${item.name})`
                        : item.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      Min threshold: {item.lowStockThreshold} {item.unit}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-semibold text-amber-800 font-mono tabular-nums">
                      {item.stockQty} {item.unit} left
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent Transactions & AI Voice Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              {t.dashboard.recentTransactions}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {transactions.slice(0, 6).map((tx) => (
              <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {tx.items.length > 0
                      ? tx.items.map((i) => `${i.productName} (${i.quantity}${i.unit})`).join(', ')
                      : tx.category || tx.customerName || tx.type}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono">{tx.invoiceNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tx.transactionDate}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{tx.paymentMethod}</span>
                    {tx.customerName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{tx.customerName}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-sm font-bold font-mono tabular-nums ${
                      tx.type === 'expense'
                        ? 'text-red-700'
                        : tx.type === 'udhar_sale'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {tx.type === 'expense' ? '-' : '+'}
                    {formatCurrency(tx.totalAmount, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 capitalize">
                    {tx.type.replace('_', ' ')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-teal-700" />
              Recent Voice Summaries
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Open Voice AI
            </button>
          </div>
          {voiceLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No voice commands recorded yet. Tap the mic to speak!
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {voiceLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="py-2.5 space-y-1">
                  <div className="text-xs font-medium text-slate-900">
                    “{log.rawTranscript}”
                  </div>
                  <div className="text-xs text-slate-600">{log.aiSummary}</div>
                  <div className="text-[11px] text-slate-400">
                    {log.language.toUpperCase()} · {log.intent} · {Math.round(log.confidence * 100)}%
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
