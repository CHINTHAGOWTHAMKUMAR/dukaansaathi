export type LanguageCode = 'te' | 'hi' | 'en';

export type ShopType =
  | 'kirana'
  | 'grocery'
  | 'vegetable'
  | 'pharmacy'
  | 'stationery'
  | 'general';

export type TransactionType = 'sale' | 'udhar_sale' | 'repayment' | 'expense';
export type PaymentMethod = 'cash' | 'upi' | 'credit';

export interface AISettings {
  requireConfirmation: boolean;
  voiceReplyEnabled: boolean;
  confidenceThreshold: number;
  modelName: string;
}

export interface ShopProfile {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  shopType: ShopType;
  defaultLanguage: LanguageCode;
  currency: string;
  upiId: string;
  gstNumber: string;
  address: string;
  categories: string[];
  expenseCategories: string[];
  aiSettings: AISettings;
  isDemo: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  shopId: string;
  name: string;
  nameTe: string;
  nameHi: string;
  sku: string;
  category: string;
  unit: string;
  sellingPrice: number;
  costPrice: number;
  stockQty: number;
  lowStockThreshold: number;
  updatedAt: string;
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  address: string;
  udharBalance: number;
  lastReminderAt: string | null;
  createdAt: string;
}

export interface TransactionItem {
  id: string;
  transactionId: string;
  productId: string | null;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface Transaction {
  id: string;
  shopId: string;
  type: TransactionType;
  invoiceNumber: string;
  customerId: string | null;
  customerName: string;
  paymentMethod: PaymentMethod;
  subtotal: number;
  totalAmount: number;
  category: string;
  notes: string;
  source: 'voice' | 'manual' | 'ai_assistant';
  transcript: string;
  language: LanguageCode;
  transactionDate: string;
  createdAt: string;
  items: TransactionItem[];
}

export interface DashboardSummary {
  todaySales: number;
  todayExpenses: number;
  todayUdharGiven: number;
  todayRepayments: number;
  estimatedProfitToday: number;
  totalOutstandingUdhar: number;
  lowStockCount: number;
  totalProducts: number;
  totalCustomers: number;
  dailyTrend: Array<{
    date: string;
    label: string;
    sales: number;
    expenses: number;
    udhar: number;
  }>;
}

export interface ReportSummary {
  period: 'daily' | 'weekly' | 'monthly' | 'custom';
  startDate: string;
  endDate: string;
  totalSales: number;
  cashSales: number;
  upiSales: number;
  creditSales: number;
  repaymentsCollected: number;
  totalExpenses: number;
  estimatedProfit: number;
  transactionCount: number;
  topProducts: Array<{
    productName: string;
    quantity: number;
    unit: string;
    revenue: number;
  }>;
  expensesByCategory: Array<{
    category: string;
    amount: number;
  }>;
}

export type AIIntent =
  | 'record_sale'
  | 'record_udhar_sale'
  | 'record_repayment'
  | 'record_expense'
  | 'query_sales'
  | 'query_low_stock'
  | 'query_udhar'
  | 'generate_report'
  | 'add_product'
  | 'add_customer'
  | 'confirm_pending'
  | 'cancel_pending'
  | 'clarify'
  | 'unknown';

export interface ProposedTransactionItem {
  productName: string;
  matchedProductId: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
  isUnknownProduct: boolean;
}

export interface ProposedTransaction {
  type: TransactionType;
  items: ProposedTransactionItem[];
  customerName: string;
  matchedCustomerId: string | null;
  isUnknownCustomer: boolean;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  expenseCategory: string;
  notes: string;
  date: string;
}

export interface ProposedProduct {
  name: string;
  nameTe: string;
  nameHi: string;
  category: string;
  unit: string;
  sellingPrice: number;
  costPrice: number;
  stockQty: number;
  lowStockThreshold: number;
}

export interface ProposedCustomer {
  name: string;
  phone: string;
  address: string;
}

export interface AIUnderstandingResult {
  intent: AIIntent;
  confidence: number;
  detectedLanguage: LanguageCode | 'mixed';
  summary: string;
  assistantReply: string;
  needsConfirmation: boolean;
  missingFields: string[];
  clarificationQuestion: string;
  proposedTransaction: ProposedTransaction | null;
  proposedProduct: ProposedProduct | null;
  proposedCustomer: ProposedCustomer | null;
  queryResult: {
    title: string;
    metrics: Array<{ label: string; value: string }>;
    items: Array<{ name: string; detail: string }>;
  } | null;
}

export interface BusinessInsightResult {
  headline: string;
  highlights: string[];
  restockSuggestions: Array<{
    productName: string;
    currentStock: string;
    suggestedOrder: string;
    reason: string;
  }>;
  udharFollowups: Array<{
    customerName: string;
    balance: number;
    suggestedMessage: string;
  }>;
  salesTrendNote: string;
}

export interface VoiceLogEntry {
  id: string;
  language: LanguageCode;
  rawTranscript: string;
  aiSummary: string;
  intent: string;
  confidence: number;
  status: 'pending_confirm' | 'confirmed' | 'cancelled' | 'clarification' | 'answered';
  createdAt: string;
}

export interface ShopSnapshot {
  shop: ShopProfile;
  products: Product[];
  customers: Customer[];
  transactions: Transaction[];
  dashboard: DashboardSummary;
  voiceLogs: VoiceLogEntry[];
}
