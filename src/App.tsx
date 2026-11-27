/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Mic,
  Receipt,
  Package,
  Users,
  Wallet,
  BarChart3,
  Settings,
  Store,
  WifiOff,
  RefreshCw,
  Grid,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { DashboardView, type AppSection } from './components/DashboardView';
import { VoiceAssistantPanel } from './components/VoiceAssistantPanel';
import { SalesBillingView } from './components/SalesBillingView';
import { InventoryView } from './components/InventoryView';
import { CustomersUdharView } from './components/CustomersUdharView';
import { ExpensesView } from './components/ExpensesView';
import { ReportsInsightsView } from './components/ReportsInsightsView';
import { SettingsView } from './components/SettingsView';
import {
  api,
  getOfflineQueue,
  removeOfflineQueuedItem,
  saveOfflineSnapshot,
  setAuthToken,
} from './lib/api';
import { TRANSLATIONS } from './i18n';
import type { LanguageCode, ShopSnapshot } from './types';

export default function App() {
  const [snapshot, setSnapshot] = useState<ShopSnapshot | null>(null);
  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [language, setLanguage] = useState<LanguageCode>('te');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshQueueCount = (shopId: string) => {
    setOfflineQueueCount(getOfflineQueue(shopId).length);
  };

  const handleSnapshotUpdate = (next: ShopSnapshot) => {
    setSnapshot(next);
    saveOfflineSnapshot(next.shop.id, next);
    refreshQueueCount(next.shop.id);
  };

  const handleAuthenticated = (initialSnapshot: ShopSnapshot) => {
    setSnapshot(initialSnapshot);
    setLanguage(initialSnapshot.shop.defaultLanguage || 'te');
    saveOfflineSnapshot(initialSnapshot.shop.id, initialSnapshot);
    refreshQueueCount(initialSnapshot.shop.id);
    setActiveSection('dashboard');
  };

  const syncOfflineQueue = async () => {
    if (!snapshot || !isOnline) return;
    const queue = getOfflineQueue(snapshot.shop.id);
    if (queue.length === 0) return;

    setSyncingOffline(true);
    let latestSnapshot = snapshot;
    for (const item of queue) {
      try {
        const res = await api.createTransaction({
          ...item.payload,
          allowDuplicate: true,
        });
        latestSnapshot = res.snapshot;
        removeOfflineQueuedItem(snapshot.shop.id, item.localId);
      } catch {
        // Leave remaining items in queue for next retry
        break;
      }
    }
    handleSnapshotUpdate(latestSnapshot);
    setSyncingOffline(false);
  };

  useEffect(() => {
    if (isOnline && snapshot && offlineQueueCount > 0) {
      syncOfflineQueue();
    }
  }, [isOnline, snapshot?.shop.id]);

  const handleLanguageSwitch = async (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    if (snapshot && isOnline) {
      try {
        const res = await api.updateSettings({ defaultLanguage: nextLang });
        handleSnapshotUpdate({ ...snapshot, shop: res.shop });
      } catch {
        // Local state already switched immediately
      }
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout network error
    }
    setAuthToken(null);
    setSnapshot(null);
    setVoiceModalOpen(false);
    setMobileMoreOpen(false);
  };

  if (!snapshot) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  const t = TRANSLATIONS[language];

  const navItems: Array<{ id: AppSection; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'voice', label: t.nav.voice, icon: <Mic className="w-4 h-4" /> },
    { id: 'sales', label: t.nav.sales, icon: <Receipt className="w-4 h-4" /> },
    { id: 'inventory', label: t.nav.inventory, icon: <Package className="w-4 h-4" /> },
    { id: 'udhar', label: t.nav.udhar, icon: <Users className="w-4 h-4" /> },
    { id: 'expenses', label: t.nav.expenses, icon: <Wallet className="w-4 h-4" /> },
    { id: 'reports', label: t.nav.reports, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'settings', label: t.nav.settings, icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30 no-print">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200">
          <div className="w-9 h-9 rounded-xl bg-teal-700 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5 text-white" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            {t.appName}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className={active ? 'text-teal-700' : 'text-slate-500'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Shopkeeper Profile Footer */}
        <div className="p-4 border-t border-slate-200 flex items-center gap-3">
          {!avatarFailed ? (
            <img
              src="/src/assets/images/shop_owner_avatar_1795788441520.jpg"
              alt={snapshot.shop.ownerName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-800 font-bold flex items-center justify-center shrink-0">
              {snapshot.shop.ownerName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {snapshot.shop.ownerName}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{snapshot.shop.name}</div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Compact Top Bar (<= 56px mobile, 64px desktop) */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          {/* Left: Mobile Brand or Desktop Current Section */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-lg bg-teal-700 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4 text-white" />
            </div>
            <span className="font-display font-bold text-base text-slate-900 truncate">
              <span className="lg:hidden">{t.appName}</span>
              <span className="hidden lg:inline">
                {navItems.find((n) => n.id === activeSection)?.label || t.appName}
              </span>
            </span>
          </div>

          {/* Center: Language Segmented Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            {(
              [
                ['te', 'తెలుగు'],
                ['hi', 'हिन्दी'],
                ['en', 'EN'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => handleLanguageSwitch(code)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  language === code
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Right: Primary Mic Action */}
          <div className="flex items-center gap-2 shrink-0">
            {offlineQueueCount > 0 && isOnline && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                disabled={syncingOffline}
                className="h-9 px-3 rounded-xl bg-amber-100 text-amber-900 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{t.actions.syncOffline}</span> ({offlineQueueCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setVoiceModalOpen(true)}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">{t.actions.speakNow}</span>
            </button>
          </div>
        </header>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Offline mode — viewing cached store data. Manual bills &amp; expenses will queue locally ({offlineQueueCount} pending).
            </span>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              snapshot={snapshot}
              language={language}
              onNavigate={setActiveSection}
              onOpenVoiceModal={() => setVoiceModalOpen(true)}
            />
          )}
          {activeSection === 'voice' && (
            <VoiceAssistantPanel
              snapshot={snapshot}
              language={language}
              isOnline={isOnline}
              onSnapshotUpdate={handleSnapshotUpdate}
            />
          )}
          {activeSection === 'sales' && (
            <SalesBillingView
              snapshot={snapshot}
              language={language}
              isOnline={isOnline}
              onSnapshotUpdate={handleSnapshotUpdate}
              onOfflineQueued={() => refreshQueueCount(snapshot.shop.id)}
            />
          )}
          {activeSection === 'inventory' && (
            <InventoryView
              snapshot={snapshot}
              language={language}
              onSnapshotUpdate={handleSnapshotUpdate}
            />
          )}
          {activeSection === 'udhar' && (
            <CustomersUdharView
              snapshot={snapshot}
              language={language}
              isOnline={isOnline}
              onSnapshotUpdate={handleSnapshotUpdate}
              onOfflineQueued={() => refreshQueueCount(snapshot.shop.id)}
            />
          )}
          {activeSection === 'expenses' && (
            <ExpensesView
              snapshot={snapshot}
              language={language}
              isOnline={isOnline}
              onSnapshotUpdate={handleSnapshotUpdate}
              onOfflineQueued={() => refreshQueueCount(snapshot.shop.id)}
            />
          )}
          {activeSection === 'reports' && (
            <ReportsInsightsView
              snapshot={snapshot}
              language={language}
              isOnline={isOnline}
            />
          )}
          {activeSection === 'settings' && (
            <SettingsView
              snapshot={snapshot}
              language={language}
              onLanguageChange={handleLanguageSwitch}
              onSnapshotUpdate={handleSnapshotUpdate}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (56px height) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center no-print">
        <button
          type="button"
          onClick={() => {
            setActiveSection('dashboard');
            setMobileMoreOpen(false);
          }}
          className={`flex flex-col items-center justify-center h-full text-[10px] font-medium ${
            activeSection === 'dashboard' ? 'text-teal-700' : 'text-slate-500'
          }`}
        >
          <LayoutDashboard className="w-5 h-5 mb-0.5" />
          <span className="truncate">{t.mobileNav.home}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setVoiceModalOpen(true);
            setMobileMoreOpen(false);
          }}
          className="flex flex-col items-center justify-center h-full text-[10px] font-semibold text-teal-700"
        >
          <Mic className="w-5 h-5 mb-0.5" />
          <span className="truncate">{t.mobileNav.voice}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSection('sales');
            setMobileMoreOpen(false);
          }}
          className={`flex flex-col items-center justify-center h-full text-[10px] font-medium ${
            activeSection === 'sales' ? 'text-teal-700' : 'text-slate-500'
          }`}
        >
          <Receipt className="w-5 h-5 mb-0.5" />
          <span className="truncate">{t.mobileNav.sales}</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={`flex flex-col items-center justify-center h-full text-[10px] font-medium ${
            ['inventory', 'udhar', 'expenses', 'reports', 'settings'].includes(activeSection)
              ? 'text-teal-700'
              : 'text-slate-500'
          }`}
        >
          <Grid className="w-5 h-5 mb-0.5" />
          <span className="truncate">{t.mobileNav.more}</span>
        </button>
      </nav>

      {/* Mobile More Sheet */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-xs flex items-end no-print"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl p-5 pb-8 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-2" />
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-base text-slate-900">
                Shop Modules
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-1.5 rounded-lg text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {navItems
                .filter((i) => !['dashboard', 'sales'].includes(i.id))
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${
                      activeSection === item.id
                        ? 'bg-teal-50 border-teal-300 text-teal-800'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Always-Accessible Voice Assistant Modal */}
      {voiceModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 no-print"
          onClick={() => setVoiceModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-3xl h-[88vh] sm:h-[82vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <VoiceAssistantPanel
              snapshot={snapshot}
              language={language}
              isOnline={isOnline}
              onSnapshotUpdate={handleSnapshotUpdate}
              onClose={() => setVoiceModalOpen(false)}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}
