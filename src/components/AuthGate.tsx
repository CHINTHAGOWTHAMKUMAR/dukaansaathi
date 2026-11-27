import React, { useEffect, useState } from 'react';
import { Store, ArrowRight, ShieldCheck, Globe, Phone, Lock, PlusCircle, Sparkles } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { LanguageCode, ShopSnapshot, ShopType } from '../types';

interface AuthGateProps {
  onAuthenticated: (snapshot: ShopSnapshot) => void;
}

interface DemoShopSummary {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  shopType: string;
  defaultLanguage: LanguageCode;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'demo' | 'login' | 'register'>('demo');
  const [demoShops, setDemoShops] = useState<DemoShopSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Login form
  const [phone, setPhone] = useState('9876543210');
  const [pin, setPin] = useState('1234');

  // Register form
  const [regName, setRegName] = useState('');
  const [regOwner, setRegOwner] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regType, setRegType] = useState<ShopType>('kirana');
  const [regLang, setRegLang] = useState<LanguageCode>('te');
  const [regAddress, setRegAddress] = useState('');
  const [seedStarter, setSeedStarter] = useState(true);

  useEffect(() => {
    api
      .getDemoShops()
      .then((res) => setDemoShops(res.shops))
      .catch(() => {});
  }, []);

  const handleDemoEnter = async (shopId?: string) => {
    setError(null);
    setLoading(true);
    try {
      const { token, snapshot } = await api.demoLogin(shopId);
      setAuthToken(token);
      onAuthenticated(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open demo shop.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { token, snapshot } = await api.login(phone, pin);
      setAuthToken(token);
      onAuthenticated(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { token, snapshot } = await api.register({
        name: regName,
        ownerName: regOwner,
        phone: regPhone,
        pin: regPin,
        shopType: regType,
        defaultLanguage: regLang,
        address: regAddress,
        seedStarterItems: seedStarter,
      });
      setAuthToken(token);
      onAuthenticated(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Visual Column */}
        <div className="lg:col-span-5 relative bg-slate-900 text-white flex flex-col justify-between min-h-[260px] lg:min-h-[600px]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/kirana_store_counter_1795788442869.jpg"
              alt="Modern Indian kirana grocery shop counter"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-teal-900 via-slate-900 to-slate-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-slate-950/40" />

          <div className="relative z-10 p-6 sm:p-8">
            <div className="inline-flex items-center gap-2.5 text-white">
              <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center shrink-0">
                <Store className="w-5 h-5 text-white" />
              </div>
              <span className="font-display text-xl font-bold tracking-tight">DukaanSaathi</span>
            </div>
          </div>

          <div className="relative z-10 p-6 sm:p-8 space-y-4">
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-balance">
              Run your entire shop by speaking naturally.
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Record sales, manage stock, track Udhar credit, log expenses, and check profits in Telugu, Hindi, or English.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-teal-400" />
                తెలుగు · हिन्दी · English
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                Isolated Shop Ledger
              </span>
            </div>
          </div>
        </div>

        {/* Right Interactive Column */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          {/* Segmented Mode Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('demo');
                setError(null);
              }}
              className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'demo' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Demo Mode
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Shop Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              New Shop
            </button>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {mode === 'demo' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Instant Demo Access
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Explore DukaanSaathi with realistic pre-loaded inventory, Udhar balances, and 7-day sales history. Each shop has strictly isolated data.
                </p>
              </div>

              <div className="space-y-3">
                {demoShops.length > 0 ? (
                  demoShops.map((shop) => (
                    <button
                      key={shop.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoEnter(shop.id)}
                      className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 transition-colors flex items-center justify-between gap-4 min-h-[72px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{shop.name}</div>
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                          <span>Owner: {shop.ownerName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{shop.shopType}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Default:{' '}
                            {shop.defaultLanguage === 'te'
                              ? 'తెలుగు'
                              : shop.defaultLanguage === 'hi'
                              ? 'हिन्दी'
                              : 'English'}
                          </span>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-medium shrink-0">
                        {loading ? 'Opening...' : 'Open Shop'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoEnter('shop-demo-kirana')}
                    className="w-full py-3.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-medium text-sm flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    {loading ? 'Loading Demo Store...' : 'Enter Sri Lakshmi Kirana Demo'}
                  </button>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
                Demo credentials for manual sign-in: Phone <span className="font-mono text-slate-700">9876543210</span> · PIN <span className="font-mono text-slate-700">1234</span>
              </div>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Sign in to your Shop</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Enter your registered phone number and 4-digit shop PIN.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone Number</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    placeholder="e.g., 9876543210"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Shop PIN</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    placeholder="4-digit PIN"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2"
              >
                {loading ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Create New Shop Account</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Your shop data is strictly isolated from all other stores.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g., Balaji Kirana Store"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name</label>
                  <input
                    type="text"
                    required
                    value={regOwner}
                    onChange={(e) => setRegOwner(e.target.value)}
                    placeholder="e.g., Suresh Reddy"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">4-Digit PIN</label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={regPin}
                    onChange={(e) => setRegPin(e.target.value)}
                    placeholder="Choose PIN"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shop Type</label>
                  <select
                    value={regType}
                    onChange={(e) => setRegType(e.target.value as ShopType)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="kirana">Kirana / Grocery</option>
                    <option value="vegetable">Vegetable Vendor</option>
                    <option value="pharmacy">Pharmacy</option>
                    <option value="stationery">Stationery Store</option>
                    <option value="general">General Retail</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Language</label>
                  <select
                    value={regLang}
                    onChange={(e) => setRegLang(e.target.value as LanguageCode)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="te">Telugu (తెలుగు)</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address (Optional)</label>
                <input
                  type="text"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="Market road, city"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={seedStarter}
                  onChange={(e) => setSeedStarter(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded"
                />
                Include starter items (Rice, Sugar, Oil) to test immediately
              </label>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2"
              >
                <PlusCircle className="w-4 h-4" />
                {loading ? 'Creating Shop...' : 'Create Shop & Start'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
