import type {
  AIUnderstandingResult,
  BusinessInsightResult,
  Customer,
  LanguageCode,
  PaymentMethod,
  Product,
  ProposedTransaction,
  ReportSummary,
  ShopProfile,
  ShopSnapshot,
  ShopType,
  Transaction,
  TransactionType,
} from '../types';

let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  public status: number;
  public duplicateDetected?: boolean;
  public existingTransaction?: Transaction;

  constructor(
    message: string,
    status: number,
    extra?: { duplicateDetected?: boolean; existingTransaction?: Transaction }
  ) {
    super(message);
    this.status = status;
    this.duplicateDetected = extra?.duplicateDetected;
    this.existingTransaction = extra?.existingTransaction;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, {
      duplicateDetected: data.duplicateDetected,
      existingTransaction: data.existingTransaction,
    });
  }
  return data as T;
}

// Offline business snapshot cache & pending transaction queue (zero auth tokens stored)
const CACHE_PREFIX = 'dukaansaathi_snapshot_';
const QUEUE_PREFIX = 'dukaansaathi_offline_queue_';

export interface OfflineTransactionPayload {
  localId: string;
  queuedAt: string;
  payload: {
    type: TransactionType;
    customerId?: string | null;
    customerName?: string;
    paymentMethod?: PaymentMethod;
    category?: string;
    notes?: string;
    source?: 'voice' | 'manual' | 'ai_assistant';
    transcript?: string;
    language?: LanguageCode;
    transactionDate?: string;
    totalAmount?: number;
    items?: Array<{
      productId?: string | null;
      productName: string;
      quantity: number;
      unit?: string;
      unitPrice: number;
    }>;
  };
}

export function saveOfflineSnapshot(shopId: string, snapshot: ShopSnapshot): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${shopId}`, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
}

export function loadOfflineSnapshot(shopId: string): ShopSnapshot | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${shopId}`);
    return raw ? (JSON.parse(raw) as ShopSnapshot) : null;
  } catch {
    return null;
  }
}

export function getOfflineQueue(shopId: string): OfflineTransactionPayload[] {
  try {
    const raw = localStorage.getItem(`${QUEUE_PREFIX}${shopId}`);
    return raw ? (JSON.parse(raw) as OfflineTransactionPayload[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineTransaction(
  shopId: string,
  payload: OfflineTransactionPayload['payload']
): OfflineTransactionPayload[] {
  const queue = getOfflineQueue(shopId);
  const next: OfflineTransactionPayload[] = [
    ...queue,
    {
      localId: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      queuedAt: new Date().toISOString(),
      payload,
    },
  ];
  try {
    localStorage.setItem(`${QUEUE_PREFIX}${shopId}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeOfflineQueuedItem(shopId: string, localId: string): OfflineTransactionPayload[] {
  const next = getOfflineQueue(shopId).filter((item) => item.localId !== localId);
  try {
    localStorage.setItem(`${QUEUE_PREFIX}${shopId}`, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export const api = {
  getDemoShops() {
    return request<{
      shops: Array<{
        id: string;
        name: string;
        ownerName: string;
        phone: string;
        shopType: string;
        defaultLanguage: LanguageCode;
      }>;
    }>('/api/auth/demo-shops');
  },

  demoLogin(shopId?: string) {
    return request<{ token: string; snapshot: ShopSnapshot }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ shopId }),
    });
  },

  login(phone: string, pin: string) {
    return request<{ token: string; snapshot: ShopSnapshot }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, pin }),
    });
  },

  register(input: {
    name: string;
    ownerName: string;
    phone: string;
    pin: string;
    shopType: ShopType;
    defaultLanguage: LanguageCode;
    address?: string;
    upiId?: string;
    seedStarterItems?: boolean;
  }) {
    return request<{ token: string; snapshot: ShopSnapshot }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  getSnapshot() {
    return request<{ snapshot: ShopSnapshot }>('/api/shop/snapshot');
  },

  updateSettings(updates: Partial<ShopProfile>) {
    return request<{ shop: ShopProfile }>('/api/shop/settings', {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  resetDemo() {
    return request<{ snapshot: ShopSnapshot }>('/api/demo/reset', { method: 'POST' });
  },

  upsertProduct(product: {
    id?: string;
    name: string;
    nameTe?: string;
    nameHi?: string;
    sku?: string;
    category?: string;
    unit?: string;
    sellingPrice: number;
    costPrice?: number;
    stockQty: number;
    lowStockThreshold?: number;
  }) {
    return request<{ product: Product; snapshot: ShopSnapshot }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(product),
    });
  },

  adjustStock(productId: string, deltaQty: number) {
    return request<{ product: Product; snapshot: ShopSnapshot }>(
      `/api/products/${encodeURIComponent(productId)}/stock`,
      {
        method: 'POST',
        body: JSON.stringify({ deltaQty }),
      }
    );
  },

  deleteProduct(productId: string) {
    return request<{ snapshot: ShopSnapshot }>(`/api/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    });
  },

  upsertCustomer(customer: { id?: string; name: string; phone?: string; address?: string }) {
    return request<{ customer: Customer; snapshot: ShopSnapshot }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(customer),
    });
  },

  markReminderSent(customerId: string) {
    return request<{ customer: Customer; snapshot: ShopSnapshot }>(
      `/api/customers/${encodeURIComponent(customerId)}/remind`,
      { method: 'POST' }
    );
  },

  createTransaction(payload: OfflineTransactionPayload['payload'] & { allowDuplicate?: boolean }) {
    return request<{ transaction: Transaction; warnings: string[]; snapshot: ShopSnapshot }>(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  deleteTransaction(txId: string) {
    return request<{ snapshot: ShopSnapshot }>(`/api/transactions/${encodeURIComponent(txId)}`, {
      method: 'DELETE',
    });
  },

  getReport(period: 'daily' | 'weekly' | 'monthly' | 'custom', startDate?: string, endDate?: string) {
    const params = new URLSearchParams({ period });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    return request<{ report: ReportSummary }>(`/api/reports?${params.toString()}`);
  },

  transcribeAndUnderstand(params: {
    audioBase64: string;
    mimeType: string;
    language: LanguageCode;
    pendingTransaction?: ProposedTransaction | null;
  }) {
    return request<{ transcript: string; understanding: AIUnderstandingResult }>(
      '/api/ai/transcribe',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
  },

  understandText(params: {
    transcript: string;
    language: LanguageCode;
    speechConfidence?: number;
    pendingTransaction?: ProposedTransaction | null;
  }) {
    return request<{ understanding: AIUnderstandingResult }>('/api/ai/understand', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  synthesizeSpeech(text: string, language: LanguageCode) {
    return request<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
      method: 'POST',
      body: JSON.stringify({ text, language }),
    });
  },

  getInsights(language: LanguageCode) {
    return request<{ insights: BusinessInsightResult }>('/api/ai/insights', {
      method: 'POST',
      body: JSON.stringify({ language }),
    });
  },
};
