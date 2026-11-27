import React, { useEffect, useState } from 'react';
import { Download, Sparkles, RefreshCw, TrendingUp, PackageCheck, MessageCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, TRANSLATIONS } from '../i18n';
import type { BusinessInsightResult, LanguageCode, ReportSummary, ShopSnapshot } from '../types';

interface ReportsInsightsViewProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  isOnline: boolean;
}

export const ReportsInsightsView: React.FC<ReportsInsightsViewProps> = ({
  snapshot,
  language,
  isOnline,
}) => {
  const t = TRANSLATIONS[language];
  const currency = snapshot.shop.currency || 'INR';

  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('monthly');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 8) + '01');
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const [insights, setInsights] = useState<BusinessInsightResult | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = async () => {
    setLoadingReport(true);
    setError(null);
    try {
      const res = await api.getReport(period, startDate, endDate);
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report.');
    } finally {
      setLoadingReport(false);
    }
  };

  useEffect(() => {
    if (isOnline) {
      loadReport();
    }
  }, [period, snapshot.transactions.length]);

  const handleGenerateInsights = async () => {
    if (!isOnline) {
      setError('AI Insights require an active internet connection.');
      return;
    }
    setLoadingInsights(true);
    setError(null);
    try {
      const res = await api.getInsights(language);
      setInsights(res.insights);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI insights.');
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    const rows = [
      ['Report Period', `${report.startDate} to ${report.endDate}`],
      ['Total Sales', String(report.totalSales)],
      ['Cash Sales', String(report.cashSales)],
      ['UPI Sales', String(report.upiSales)],
      ['Udhar Credit Sales', String(report.creditSales)],
      ['Udhar Repayments Collected', String(report.repaymentsCollected)],
      ['Total Expenses', String(report.totalExpenses)],
      ['Estimated Profit', String(report.estimatedProfit)],
      [],
      ['Top Products', 'Quantity', 'Unit', 'Revenue'],
      ...report.topProducts.map((p) => [p.productName, String(p.quantity), p.unit, String(p.revenue)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `DukaanSaathi_${period}_report_${report.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Period Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">{t.nav.reports}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {report ? `${report.startDate} to ${report.endDate}` : 'Select report period'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(['daily', 'weekly', 'monthly', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize ${
                  period === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
              />
              <button
                type="button"
                onClick={loadReport}
                className="h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-medium"
              >
                Apply
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={!report}
            onClick={handleDownloadCsv}
            className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            {t.actions.downloadCsv}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Report Metrics */}
      {loadingReport ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
          Calculating verified financial totals...
        </div>
      ) : (
        report && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Total Sales</div>
                <div className="mt-1.5 text-2xl font-bold font-mono text-slate-900">
                  {formatCurrency(report.totalSales, currency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {report.transactionCount} transactions
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Estimated Profit</div>
                <div
                  className={`mt-1.5 text-2xl font-bold font-mono ${
                    report.estimatedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatCurrency(report.estimatedProfit, currency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Net after expenses</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Total Expenses</div>
                <div className="mt-1.5 text-2xl font-bold font-mono text-red-700">
                  {formatCurrency(report.totalExpenses, currency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Operating costs</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-xs text-slate-500">Udhar Collected</div>
                <div className="mt-1.5 text-2xl font-bold font-mono text-teal-700">
                  {formatCurrency(report.repaymentsCollected, currency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Credit given: {formatCurrency(report.creditSales, currency)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Top Selling Products
                </h3>
                <div className="divide-y divide-slate-100 text-xs">
                  {report.topProducts.map((p, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-900">{p.productName}</span>
                        <span className="ml-2 text-slate-500 font-mono">
                          ({p.quantity} {p.unit})
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-900">
                        {formatCurrency(p.revenue, currency)}
                      </span>
                    </div>
                  ))}
                  {report.topProducts.length === 0 && (
                    <p className="py-4 text-slate-400">No itemized product sales in this period.</p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Payment Mode Split
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-600">Cash Sales</span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatCurrency(report.cashSales, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-600">UPI / Digital Sales</span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatCurrency(report.upiSales, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-slate-600">Udhar Credit Sales</span>
                    <span className="font-mono font-bold text-amber-700">
                      {formatCurrency(report.creditSales, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )
      )}

      {/* AI Business Insights & Restocking Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-teal-700" />
              AI Business Insights & Restocking Advisor
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated in your selected language ({language.toUpperCase()}) from your live sales, stock, and Udhar data
            </p>
          </div>
          <button
            type="button"
            disabled={loadingInsights || !isOnline}
            onClick={handleGenerateInsights}
            className="h-11 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-2 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loadingInsights ? 'animate-spin' : ''}`} />
            {loadingInsights ? 'Analyzing Shop Data...' : t.actions.generateInsights}
          </button>
        </div>

        {!insights ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
            Click &ldquo;{t.actions.generateInsights}&rdquo; to receive tailored restocking quantities, sales trend observations, and ready-to-send customer Udhar reminders.
          </div>
        ) : (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200">
              <div className="text-sm font-bold text-teal-950">{insights.headline}</div>
              <p className="text-xs text-teal-900 mt-1.5 leading-relaxed">{insights.salesTrendNote}</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-teal-700" />
                  Key Business Highlights
                </h4>
                <ul className="space-y-2 text-xs text-slate-700">
                  {insights.highlights.map((h, i) => (
                    <li key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      {h}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <PackageCheck className="w-4 h-4 text-amber-700" />
                  Restocking Suggestions
                </h4>
                <div className="space-y-2 text-xs">
                  {insights.restockSuggestions.map((r, i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="font-semibold text-slate-900">
                        {r.productName} · <span className="text-teal-700">Order {r.suggestedOrder}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        Current: {r.currentStock} — {r.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-emerald-700" />
                  Udhar Collection Drafts
                </h4>
                <div className="space-y-2 text-xs">
                  {insights.udharFollowups.map((u, i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex justify-between font-semibold text-slate-900">
                        <span>{u.customerName}</span>
                        <span className="font-mono text-amber-700">
                          {formatCurrency(u.balance, currency)}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-1 leading-relaxed">{u.suggestedMessage}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
