import React, { useState } from 'react';
import { Save, RotateCcw, LogOut, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { TRANSLATIONS } from '../i18n';
import type { LanguageCode, ShopSnapshot, ShopType } from '../types';

interface SettingsViewProps {
  snapshot: ShopSnapshot;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onSnapshotUpdate: (snapshot: ShopSnapshot) => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  snapshot,
  language,
  onLanguageChange,
  onSnapshotUpdate,
  onLogout,
}) => {
  const t = TRANSLATIONS[language];
  const { shop } = snapshot;

  const [name, setName] = useState(shop.name);
  const [ownerName, setOwnerName] = useState(shop.ownerName);
  const [shopType, setShopType] = useState<ShopType>(shop.shopType);
  const [address, setAddress] = useState(shop.address);
  const [upiId, setUpiId] = useState(shop.upiId);
  const [gstNumber, setGstNumber] = useState(shop.gstNumber);
  const [currency, setCurrency] = useState(shop.currency);
  const [categoriesText, setCategoriesText] = useState(shop.categories.join(', '));
  const [expenseCategoriesText, setExpenseCategoriesText] = useState(
    shop.expenseCategories.join(', ')
  );
  const [requireConfirmation, setRequireConfirmation] = useState(
    shop.aiSettings?.requireConfirmation ?? true
  );
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(
    shop.aiSettings?.voiceReplyEnabled ?? true
  );
  const [confidenceThreshold, setConfidenceThreshold] = useState(
    shop.aiSettings?.confidenceThreshold ?? 0.6
  );
  const [modelName, setModelName] = useState(
    shop.aiSettings?.modelName || 'gemini-4-hydrogen'
  );

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const categories = categoriesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const expenseCategories = expenseCategoriesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.updateSettings({
        name,
        ownerName,
        shopType,
        defaultLanguage: language,
        currency,
        upiId,
        gstNumber,
        address,
        categories,
        expenseCategories,
        aiSettings: {
          requireConfirmation,
          voiceReplyEnabled,
          confidenceThreshold,
          modelName,
        },
      });
      onSnapshotUpdate({ ...snapshot, shop: res.shop });
      setSavedMsg('Shop settings and AI rules updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setError(null);
    try {
      const res = await api.resetDemo();
      onSnapshotUpdate(res.snapshot);
      setSavedMsg('Demo store data restored to initial state.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset demo.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">{t.nav.settings}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure language, shop details, categories, and AI safety rules
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-xs font-medium text-slate-700 hover:text-red-700 inline-flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          {t.actions.signOut} / Switch Shop
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Language & Shop Details */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            Language & Shop Profile
          </h3>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Assistant & Interface Language
            </label>
            <div className="grid grid-cols-3 gap-2 max-w-md">
              {(
                [
                  ['te', 'తెలుగు (Telugu)'],
                  ['hi', 'हिन्दी (Hindi)'],
                  ['en', 'English'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onLanguageChange(code)}
                  className={`h-11 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                    language === code
                      ? 'bg-teal-700 border-teal-700 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name</label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Type</label>
              <select
                value={shopType}
                onChange={(e) => setShopType(e.target.value as ShopType)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="kirana">Kirana / Grocery</option>
                <option value="vegetable">Vegetable Vendor</option>
                <option value="pharmacy">Pharmacy</option>
                <option value="stationery">Stationery Store</option>
                <option value="general">General Retail</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UPI ID (Printed on Bills)</label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN (Optional)</label>
              <input
                type="text"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Editable Categories & AI Rules */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            Categories & AI Business Rules
          </h3>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Product Categories (comma-separated)
            </label>
            <input
              type="text"
              value={categoriesText}
              onChange={(e) => setCategoriesText(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Expense Categories (comma-separated)
            </label>
            <input
              type="text"
              value={expenseCategoriesText}
              onChange={(e) => setExpenseCategoriesText(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Gemini Reasoning Model
              </label>
              <select
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs bg-white font-mono"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Fast & Accurate)</option>
                <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Ultra Light)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Speech Noise Confidence Threshold ({Math.round(confidenceThreshold * 100)}%)
              </label>
              <input
                type="range"
                min="0.3"
                max="0.9"
                step="0.05"
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                className="w-full accent-teal-700 mt-2"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={requireConfirmation}
                onChange={(e) => setRequireConfirmation(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
              Always require read-back confirmation before saving AI financial transactions
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={voiceReplyEnabled}
                onChange={(e) => setVoiceReplyEnabled(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
              Speak assistant confirmations aloud in selected language
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {shop.isDemo && (
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetDemo}
              className="h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              {resetting ? 'Restoring Demo...' : 'Restore Demo Store Data'}
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium inline-flex items-center gap-2 ml-auto"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : t.actions.save}
          </button>
        </div>
      </form>
    </div>
  );
};
