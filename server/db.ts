import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import type {
  AISettings,
  Customer,
  DashboardSummary,
  LanguageCode,
  PaymentMethod,
  Product,
  ReportSummary,
  ShopProfile,
  ShopSnapshot,
  ShopType,
  Transaction,
  TransactionItem,
  TransactionType,
  VoiceLogEntry,
} from '../src/types.ts';

const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'dukaansaathi.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export class DuplicateTransactionError extends Error {
  public existingTransaction: Transaction;
  constructor(message: string, existingTransaction: Transaction) {
    super(message);
    this.name = 'DuplicateTransactionError';
    this.existingTransaction = existingTransaction;
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgoIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const derived = crypto.scryptSync(pin, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const DEFAULT_CATEGORIES = [
  'Grains & Rice',
  'Pulses & Dal',
  'Oils & Ghee',
  'Dairy & Bakery',
  'Spices & Masala',
  'Snacks & Beverages',
  'Household & Cleaning',
  'Personal Care',
  'Vegetables & Fruits',
];

const DEFAULT_EXPENSE_CATEGORIES = [
  'Electricity',
  'Shop Rent',
  'Stock Purchase',
  'Transport & Delivery',
  'Staff & Tea',
  'Packaging & Bags',
  'Maintenance',
  'Other',
];

const DEFAULT_AI_SETTINGS: AISettings = {
  requireConfirmation: true,
  voiceReplyEnabled: true,
  confidenceThreshold: 0.6,
  modelName: 'gemini-4-hydrogen',
};

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      pin_hash TEXT NOT NULL,
      shop_type TEXT NOT NULL DEFAULT 'kirana',
      default_language TEXT NOT NULL DEFAULT 'te',
      currency TEXT NOT NULL DEFAULT 'INR',
      upi_id TEXT NOT NULL DEFAULT '',
      gst_number TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      categories_json TEXT NOT NULL,
      expense_categories_json TEXT NOT NULL,
      ai_settings_json TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL,
      name TEXT NOT NULL,
      name_te TEXT NOT NULL DEFAULT '',
      name_hi TEXT NOT NULL DEFAULT '',
      sku TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      unit TEXT NOT NULL DEFAULT 'kg',
      selling_price REAL NOT NULL,
      cost_price REAL NOT NULL DEFAULT 0,
      stock_qty REAL NOT NULL DEFAULT 0,
      low_stock_threshold REAL NOT NULL DEFAULT 5,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_products_shop ON products(shop_id);

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      udhar_balance REAL NOT NULL DEFAULT 0,
      last_reminder_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_customers_shop ON customers(shop_id);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL,
      type TEXT NOT NULL,
      invoice_number TEXT NOT NULL,
      customer_id TEXT,
      customer_name TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT 'cash',
      subtotal REAL NOT NULL,
      total_amount REAL NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'manual',
      transcript TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'en',
      fingerprint TEXT NOT NULL DEFAULT '',
      transaction_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tx_shop_date ON transactions(shop_id, transaction_date);
    CREATE INDEX IF NOT EXISTS idx_tx_fingerprint ON transactions(shop_id, fingerprint, created_at);

    CREATE TABLE IF NOT EXISTS transaction_items (
      id TEXT PRIMARY KEY,
      transaction_id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      product_id TEXT,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tx_items_tx ON transaction_items(transaction_id);

    CREATE TABLE IF NOT EXISTS voice_logs (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL,
      language TEXT NOT NULL,
      raw_transcript TEXT NOT NULL,
      ai_summary TEXT NOT NULL,
      intent TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 1,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_voice_logs_shop ON voice_logs(shop_id, created_at);
  `);

  seedDemoShopsIfNeeded();
}

function seedDemoShopsIfNeeded(): void {
  const existing = db.prepare('SELECT id FROM shops WHERE id = ?').get('shop-demo-kirana');
  if (!existing) {
    seedKiranaDemoShop();
  }
  const existingVeg = db.prepare('SELECT id FROM shops WHERE id = ?').get('shop-demo-veg');
  if (!existingVeg) {
    seedVegetableDemoShop();
  }
}

export function seedKiranaDemoShop(): void {
  const shopId = 'shop-demo-kirana';
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare('DELETE FROM transaction_items WHERE shop_id = ?').run(shopId);
    db.prepare('DELETE FROM transactions WHERE shop_id = ?').run(shopId);
    db.prepare('DELETE FROM products WHERE shop_id = ?').run(shopId);
    db.prepare('DELETE FROM customers WHERE shop_id = ?').run(shopId);
    db.prepare('DELETE FROM voice_logs WHERE shop_id = ?').run(shopId);

    db.prepare(`
      INSERT INTO shops (
        id, name, owner_name, phone, pin_hash, shop_type, default_language,
        currency, upi_id, gst_number, address, categories_json,
        expense_categories_json, ai_settings_json, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        owner_name = excluded.owner_name,
        default_language = excluded.default_language,
        categories_json = excluded.categories_json,
        expense_categories_json = excluded.expense_categories_json,
        ai_settings_json = excluded.ai_settings_json
    `).run(
      shopId,
      'Sri Lakshmi Kirana & General Store',
      'Venkatesh Rao',
      '9876543210',
      hashPin('1234'),
      'kirana',
      'te',
      'INR',
      'lakshmikirana@upi',
      '36AABCU9603R1ZM',
      '14-2-88 Main Bazaar Road, Hanamkonda, Telangana',
      JSON.stringify(DEFAULT_CATEGORIES),
      JSON.stringify(DEFAULT_EXPENSE_CATEGORIES),
      JSON.stringify(DEFAULT_AI_SETTINGS),
      1,
      now
    );

    const demoProducts: Array<[string, string, string, string, string, string, string, number, number, number, number]> = [
      ['prod-rice', 'Sona Masoori Rice', 'సోనా మసూరి బియ్యం', 'सोना मसूरी चावल', 'GRN-01', 'Grains & Rice', 'kg', 50, 42, 48, 15],
      ['prod-toor', 'Toor Dal (Kandi Pappu)', 'కందిపప్పు', 'तूर दाल', 'PLS-01', 'Pulses & Dal', 'kg', 165, 142, 18, 10],
      ['prod-oil', 'Freedom Sunflower Oil (1L)', 'సన్ ఫ్లవర్ ఆయిల్', 'सूरजमुखी तेल', 'OIL-01', 'Oils & Ghee', 'L', 148, 130, 8, 10],
      ['prod-sugar', 'Refined Sugar', 'చక్కెర', 'चीनी', 'GRN-02', 'Grains & Rice', 'kg', 46, 40, 22, 10],
      ['prod-atta', 'Aashirvaad Atta (5kg)', 'గోధుమ పిండి', 'आशीर्वाद आटा', 'GRN-03', 'Grains & Rice', 'pkt', 265, 232, 4, 6],
      ['prod-milk', 'Vijaya Toned Milk (500ml)', 'పాలు', 'दूध', 'DRY-01', 'Dairy & Bakery', 'pkt', 28, 25, 14, 8],
      ['prod-salt', 'Tata Salt (1kg)', 'ఉప్పు', 'टाटा नमक', 'SPC-01', 'Spices & Masala', 'pkt', 28, 22, 26, 8],
      ['prod-turmeric', 'Turmeric Powder (200g)', 'పసుపు', 'हल्दी पाउडर', 'SPC-02', 'Spices & Masala', 'pkt', 58, 45, 3, 6],
      ['prod-tea', 'Red Label Tea (250g)', 'టీ పొడి', 'चाय पत्ती', 'SNK-01', 'Snacks & Beverages', 'pkt', 145, 124, 9, 5],
      ['prod-detergent', 'Surf Excel Quick Wash (1kg)', 'సర్ఫ్ ఎక్సెల్', 'सर्फ एक्सेल', 'HHD-01', 'Household & Cleaning', 'pkt', 135, 112, 5, 6],
      ['prod-biscuit', 'Parle-G Family Pack', 'పార్లే-జి బిస్కెట్', 'पारले-जी बिस्कुट', 'SNK-02', 'Snacks & Beverages', 'pkt', 25, 20, 32, 10],
      ['prod-soap', 'Santoor Sandal Soap (Pack of 4)', 'సంతూర్ సబ్బు', 'संतूर साबुन', 'PER-01', 'Personal Care', 'pkt', 132, 110, 4, 5],
    ];

    const insertProd = db.prepare(`
      INSERT INTO products (
        id, shop_id, name, name_te, name_hi, sku, category, unit,
        selling_price, cost_price, stock_qty, low_stock_threshold, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of demoProducts) {
      insertProd.run(p[0], shopId, p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10], now);
    }

    const demoCustomers: Array<[string, string, string, string, number]> = [
      ['cust-ravi', 'Ravi Kumar', '9848011223', 'Gandhi Nagar, Lane 3', 850],
      ['cust-sita', 'Sita Devi', '9848022334', 'Subhash Colony, House 12', 420],
      ['cust-ramesh', 'Ramesh Babu', '9848033445', 'Station Road', 1240],
      ['cust-anwar', 'Anwar Ali', '9848044556', 'Bazaar Cross Road', 0],
      ['cust-padma', 'Padma Reddy', '9848055667', 'Teachers Colony', 310],
    ];

    const insertCust = db.prepare(`
      INSERT INTO customers (id, shop_id, name, phone, address, udhar_balance, last_reminder_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
    `);
    for (const c of demoCustomers) {
      insertCust.run(c[0], shopId, c[1], c[2], c[3], c[4], now);
    }

    const insertTx = db.prepare(`
      INSERT INTO transactions (
        id, shop_id, type, invoice_number, customer_id, customer_name, payment_method,
        subtotal, total_amount, category, notes, source, transcript, language,
        fingerprint, transaction_date, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertTxItem = db.prepare(`
      INSERT INTO transaction_items (
        id, transaction_id, shop_id, product_id, product_name, quantity, unit, unit_price, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const historicalSeed: Array<{
      id: string;
      daysAgo: number;
      type: TransactionType;
      inv: string;
      custId: string | null;
      custName: string;
      method: PaymentMethod;
      cat: string;
      notes: string;
      source: 'voice' | 'manual';
      transcript: string;
      lang: LanguageCode;
      items: Array<{ prodId: string | null; name: string; qty: number; unit: string; price: number }>;
      totalOverride?: number;
    }> = [
      {
        id: 'tx-demo-1',
        daysAgo: 0,
        type: 'sale',
        inv: 'INV-1021',
        custId: null,
        custName: 'Walk-in Customer',
        method: 'cash',
        cat: 'Sales',
        notes: 'Morning counter sale',
        source: 'voice',
        transcript: 'ఈరోజు నాలుగు కిలోల బియ్యం అమ్మాను, 200 రూపాయలు.',
        lang: 'te',
        items: [{ prodId: 'prod-rice', name: 'Sona Masoori Rice', qty: 4, unit: 'kg', price: 50 }],
      },
      {
        id: 'tx-demo-2',
        daysAgo: 0,
        type: 'sale',
        inv: 'INV-1022',
        custId: 'cust-anwar',
        custName: 'Anwar Ali',
        method: 'upi',
        cat: 'Sales',
        notes: 'UPI QR Payment',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [
          { prodId: 'prod-oil', name: 'Freedom Sunflower Oil (1L)', qty: 2, unit: 'L', price: 148 },
          { prodId: 'prod-toor', name: 'Toor Dal (Kandi Pappu)', qty: 1, unit: 'kg', price: 165 },
        ],
      },
      {
        id: 'tx-demo-3',
        daysAgo: 0,
        type: 'udhar_sale',
        inv: 'INV-1023',
        custId: 'cust-ravi',
        custName: 'Ravi Kumar',
        method: 'credit',
        cat: 'Udhar',
        notes: 'Monthly grocery credit',
        source: 'voice',
        transcript: 'Ravi purchased Atta and Sugar worth ₹357 on credit.',
        lang: 'en',
        items: [
          { prodId: 'prod-atta', name: 'Aashirvaad Atta (5kg)', qty: 1, unit: 'pkt', price: 265 },
          { prodId: 'prod-sugar', name: 'Refined Sugar', qty: 2, unit: 'kg', price: 46 },
        ],
      },
      {
        id: 'tx-demo-4',
        daysAgo: 0,
        type: 'expense',
        inv: 'EXP-1009',
        custId: null,
        custName: '',
        method: 'cash',
        cat: 'Transport & Delivery',
        notes: 'Auto rickshaw unloading charges for rice bags',
        source: 'voice',
        transcript: 'ऑटो भाड़ा 180 रुपये खर्च हुआ',
        lang: 'hi',
        items: [],
        totalOverride: 180,
      },
      {
        id: 'tx-demo-5',
        daysAgo: 1,
        type: 'sale',
        inv: 'INV-1018',
        custId: null,
        custName: 'Walk-in Customer',
        method: 'upi',
        cat: 'Sales',
        notes: '',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [
          { prodId: 'prod-rice', name: 'Sona Masoori Rice', qty: 10, unit: 'kg', price: 50 },
          { prodId: 'prod-tea', name: 'Red Label Tea (250g)', qty: 2, unit: 'pkt', price: 145 },
          { prodId: 'prod-salt', name: 'Tata Salt (1kg)', qty: 2, unit: 'pkt', price: 28 },
        ],
      },
      {
        id: 'tx-demo-6',
        daysAgo: 1,
        type: 'repayment',
        inv: 'PAY-1004',
        custId: 'cust-sita',
        custName: 'Sita Devi',
        method: 'cash',
        cat: 'Udhar Repayment',
        notes: 'Partial Udhar repayment',
        source: 'voice',
        transcript: 'సీతా దేవి 300 రూపాయలు ఉధార్ కట్టింది.',
        lang: 'te',
        items: [],
        totalOverride: 300,
      },
      {
        id: 'tx-demo-7',
        daysAgo: 2,
        type: 'sale',
        inv: 'INV-1015',
        custId: null,
        custName: 'Walk-in Customer',
        method: 'cash',
        cat: 'Sales',
        notes: '',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [
          { prodId: 'prod-toor', name: 'Toor Dal (Kandi Pappu)', qty: 4, unit: 'kg', price: 165 },
          { prodId: 'prod-detergent', name: 'Surf Excel Quick Wash (1kg)', qty: 2, unit: 'pkt', price: 135 },
        ],
      },
      {
        id: 'tx-demo-8',
        daysAgo: 2,
        type: 'expense',
        inv: 'EXP-1007',
        custId: null,
        custName: '',
        method: 'upi',
        cat: 'Electricity',
        notes: 'Shop electricity bill',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [],
        totalOverride: 450,
      },
      {
        id: 'tx-demo-9',
        daysAgo: 3,
        type: 'sale',
        inv: 'INV-1012',
        custId: null,
        custName: 'Walk-in Customer',
        method: 'upi',
        cat: 'Sales',
        notes: '',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [
          { prodId: 'prod-rice', name: 'Sona Masoori Rice', qty: 12, unit: 'kg', price: 50 },
          { prodId: 'prod-oil', name: 'Freedom Sunflower Oil (1L)', qty: 3, unit: 'L', price: 148 },
        ],
      },
      {
        id: 'tx-demo-10',
        daysAgo: 4,
        type: 'sale',
        inv: 'INV-1009',
        custId: null,
        custName: 'Walk-in Customer',
        method: 'cash',
        cat: 'Sales',
        notes: '',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [
          { prodId: 'prod-atta', name: 'Aashirvaad Atta (5kg)', qty: 2, unit: 'pkt', price: 265 },
          { prodId: 'prod-soap', name: 'Santoor Sandal Soap (Pack of 4)', qty: 2, unit: 'pkt', price: 132 },
        ],
      },
      {
        id: 'tx-demo-11',
        daysAgo: 5,
        type: 'sale',
        inv: 'INV-1006',
        custId: null,
        custName: 'Walk-in Customer',
        method: 'upi',
        cat: 'Sales',
        notes: '',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [
          { prodId: 'prod-rice', name: 'Sona Masoori Rice', qty: 8, unit: 'kg', price: 50 },
          { prodId: 'prod-sugar', name: 'Refined Sugar', qty: 5, unit: 'kg', price: 46 },
        ],
      },
      {
        id: 'tx-demo-12',
        daysAgo: 6,
        type: 'sale',
        inv: 'INV-1003',
        custId: null,
        custName: 'Walk-in Customer',
        method: 'cash',
        cat: 'Sales',
        notes: '',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [
          { prodId: 'prod-toor', name: 'Toor Dal (Kandi Pappu)', qty: 6, unit: 'kg', price: 165 },
          { prodId: 'prod-milk', name: 'Vijaya Toned Milk (500ml)', qty: 10, unit: 'pkt', price: 28 },
          { prodId: 'prod-turmeric', name: 'Turmeric Powder (200g)', qty: 10, unit: 'pkt', price: 58 },
          { prodId: 'prod-detergent', name: 'Surf Excel Quick Wash (1kg)', qty: 6, unit: 'pkt', price: 135 },
          { prodId: 'prod-tea', name: 'Red Label Tea (250g)', qty: 6, unit: 'pkt', price: 145 },
        ],
      },
      {
        id: 'tx-demo-13',
        daysAgo: 6,
        type: 'expense',
        inv: 'EXP-1002',
        custId: null,
        custName: '',
        method: 'cash',
        cat: 'Packaging & Bags',
        notes: 'Paper bags and carry covers',
        source: 'manual',
        transcript: '',
        lang: 'en',
        items: [],
        totalOverride: 220,
      },
    ];

    for (const tx of historicalSeed) {
      const txDate = daysAgoIsoDate(tx.daysAgo);
      const createdAt = new Date(Date.now() - tx.daysAgo * 86400000 - 3600000).toISOString();
      const total =
        tx.totalOverride ??
        round2(tx.items.reduce((acc, item) => acc + round2(item.qty * item.price), 0));

      insertTx.run(
        tx.id,
        shopId,
        tx.type,
        tx.inv,
        tx.custId,
        tx.custName,
        tx.method,
        total,
        total,
        tx.cat,
        tx.notes,
        tx.source,
        tx.transcript,
        tx.lang,
        `seed-${tx.id}`,
        txDate,
        createdAt
      );

      for (let i = 0; i < tx.items.length; i++) {
        const it = tx.items[i];
        insertTxItem.run(
          `${tx.id}-item-${i}`,
          tx.id,
          shopId,
          it.prodId,
          it.name,
          it.qty,
          it.unit,
          it.price,
          round2(it.qty * it.price)
        );
      }
    }

    db.prepare(`
      INSERT INTO voice_logs (id, shop_id, language, raw_transcript, ai_summary, intent, confidence, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'vlog-demo-1',
      shopId,
      'te',
      'ఈరోజు నాలుగు కిలోల బియ్యం అమ్మాను, 200 రూపాయలు.',
      'Recorded cash sale of 4 kg Sona Masoori Rice for ₹200.',
      'record_sale',
      0.96,
      'confirmed',
      now
    );
  })();
}

function seedVegetableDemoShop(): void {
  const shopId = 'shop-demo-veg';
  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare(`
      INSERT INTO shops (
        id, name, owner_name, phone, pin_hash, shop_type, default_language,
        currency, upi_id, gst_number, address, categories_json,
        expense_categories_json, ai_settings_json, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      shopId,
      'Annapurna Fresh Sabzi Mandi',
      'Mahesh Verma',
      '9876500000',
      hashPin('1234'),
      'vegetable',
      'hi',
      'INR',
      'annapurnasabzi@upi',
      '',
      'Shop 7, Rythu Bazaar Lane, Hyderabad',
      JSON.stringify(['Vegetables & Fruits', 'Greens', 'Roots & Tubers', 'Herbs']),
      JSON.stringify(DEFAULT_EXPENSE_CATEGORIES),
      JSON.stringify(DEFAULT_AI_SETTINGS),
      1,
      now
    );

    const vegItems: Array<[string, string, string, string, string, string, string, number, number, number, number]> = [
      ['veg-tomato', 'Fresh Tomatoes', 'టమాటా', 'टमाटर', 'VEG-01', 'Vegetables & Fruits', 'kg', 40, 28, 30, 8],
      ['veg-onion', 'Red Onions', 'ఉల్లిపాయలు', 'प्याज', 'VEG-02', 'Roots & Tubers', 'kg', 45, 34, 42, 10],
      ['veg-potato', 'Potatoes', 'బంగాళాదుంప', 'आलू', 'VEG-03', 'Roots & Tubers', 'kg', 35, 25, 6, 10],
      ['veg-okra', 'Bhindi (Okra)', 'బెండకాయ', 'भिंडी', 'VEG-04', 'Vegetables & Fruits', 'kg', 60, 44, 12, 5],
    ];
    const insertProd = db.prepare(`
      INSERT INTO products (
        id, shop_id, name, name_te, name_hi, sku, category, unit,
        selling_price, cost_price, stock_qty, low_stock_threshold, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of vegItems) {
      insertProd.run(p[0], shopId, p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10], now);
    }

    db.prepare(`
      INSERT INTO customers (id, shop_id, name, phone, address, udhar_balance, last_reminder_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
    `).run('veg-cust-1', shopId, 'Geeta Sharma', '9811122334', 'Block B, Apt 4', 240, now);

    db.prepare(`
      INSERT INTO transactions (
        id, shop_id, type, invoice_number, customer_id, customer_name, payment_method,
        subtotal, total_amount, category, notes, source, transcript, language,
        fingerprint, transaction_date, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'veg-tx-1',
      shopId,
      'sale',
      'INV-2001',
      null,
      'Walk-in Customer',
      'cash',
      125,
      125,
      'Sales',
      'Morning vegetable sale',
      'voice',
      'आज 2 किलो टमाटर और 1 किलो प्याज बेचा 125 रुपये',
      'hi',
      'seed-veg-1',
      todayIsoDate(),
      now
    );
  })();
}

function mapShopRow(row: Record<string, unknown>): ShopProfile {
  return {
    id: String(row.id),
    name: String(row.name),
    ownerName: String(row.owner_name),
    phone: String(row.phone),
    shopType: String(row.shop_type) as ShopType,
    defaultLanguage: String(row.default_language) as LanguageCode,
    currency: String(row.currency),
    upiId: String(row.upi_id ?? ''),
    gstNumber: String(row.gst_number ?? ''),
    address: String(row.address ?? ''),
    categories: JSON.parse(String(row.categories_json || '[]')),
    expenseCategories: JSON.parse(String(row.expense_categories_json || '[]')),
    aiSettings: JSON.parse(String(row.ai_settings_json || '{}')),
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at),
  };
}

function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    shopId: String(row.shop_id),
    name: String(row.name),
    nameTe: String(row.name_te ?? ''),
    nameHi: String(row.name_hi ?? ''),
    sku: String(row.sku ?? ''),
    category: String(row.category ?? 'General'),
    unit: String(row.unit ?? 'kg'),
    sellingPrice: Number(row.selling_price),
    costPrice: Number(row.cost_price),
    stockQty: Number(row.stock_qty),
    lowStockThreshold: Number(row.low_stock_threshold),
    updatedAt: String(row.updated_at),
  };
}

function mapCustomerRow(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    shopId: String(row.shop_id),
    name: String(row.name),
    phone: String(row.phone ?? ''),
    address: String(row.address ?? ''),
    udharBalance: Number(row.udhar_balance),
    lastReminderAt: row.last_reminder_at ? String(row.last_reminder_at) : null,
    createdAt: String(row.created_at),
  };
}

export function createSession(shopId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO sessions (token_hash, shop_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, shopId, expires, now.toISOString());
  return rawToken;
}

export function verifySessionToken(rawToken: string): string | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare('SELECT shop_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { shop_id: string; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row.shop_id;
}

export function deleteSession(rawToken: string): void {
  if (!rawToken) return;
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

export function getShopById(shopId: string): ShopProfile | null {
  const row = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) as Record<string, unknown> | undefined;
  return row ? mapShopRow(row) : null;
}

export function getShopByPhone(phone: string): { shop: ShopProfile; pinHash: string } | null {
  const row = db.prepare('SELECT * FROM shops WHERE phone = ?').get(phone.trim()) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return { shop: mapShopRow(row), pinHash: String(row.pin_hash) };
}

export function listDemoShops(): Array<{ id: string; name: string; ownerName: string; phone: string; shopType: string; defaultLanguage: LanguageCode }> {
  const rows = db
    .prepare('SELECT id, name, owner_name, phone, shop_type, default_language FROM shops WHERE is_demo = 1 ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    ownerName: String(r.owner_name),
    phone: String(r.phone),
    shopType: String(r.shop_type),
    defaultLanguage: String(r.default_language) as LanguageCode,
  }));
}

export function registerNewShop(input: {
  name: string;
  ownerName: string;
  phone: string;
  pin: string;
  shopType: ShopType;
  defaultLanguage: LanguageCode;
  address?: string;
  upiId?: string;
  seedStarterItems?: boolean;
}): ShopProfile {
  const cleanPhone = input.phone.trim();
  const existing = db.prepare('SELECT id FROM shops WHERE phone = ?').get(cleanPhone);
  if (existing) {
    throw new ValidationError('A shop with this phone number already exists.');
  }
  const shopId = `shop-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(`
      INSERT INTO shops (
        id, name, owner_name, phone, pin_hash, shop_type, default_language,
        currency, upi_id, gst_number, address, categories_json,
        expense_categories_json, ai_settings_json, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      shopId,
      input.name.trim(),
      input.ownerName.trim(),
      cleanPhone,
      hashPin(input.pin),
      input.shopType,
      input.defaultLanguage,
      'INR',
      (input.upiId ?? '').trim(),
      '',
      (input.address ?? '').trim(),
      JSON.stringify(DEFAULT_CATEGORIES),
      JSON.stringify(DEFAULT_EXPENSE_CATEGORIES),
      JSON.stringify(DEFAULT_AI_SETTINGS),
      0,
      now
    );

    if (input.seedStarterItems) {
      const insertProd = db.prepare(`
        INSERT INTO products (
          id, shop_id, name, name_te, name_hi, sku, category, unit,
          selling_price, cost_price, stock_qty, low_stock_threshold, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertProd.run(`prod-${crypto.randomUUID().slice(0, 8)}`, shopId, 'Rice', 'బియ్యం', 'चावल', 'GEN-01', 'Grains & Rice', 'kg', 50, 42, 25, 10, now);
      insertProd.run(`prod-${crypto.randomUUID().slice(0, 8)}`, shopId, 'Sugar', 'చక్కెర', 'चीनी', 'GEN-02', 'Grains & Rice', 'kg', 46, 40, 15, 5, now);
      insertProd.run(`prod-${crypto.randomUUID().slice(0, 8)}`, shopId, 'Cooking Oil', 'వంట నూనె', 'खाना पकाने का तेल', 'GEN-03', 'Oils & Ghee', 'L', 145, 128, 10, 4, now);
    }
  })();

  const created = getShopById(shopId);
  if (!created) throw new Error('Failed to create shop.');
  return created;
}

export function updateShopProfile(
  shopId: string,
  updates: Partial<{
    name: string;
    ownerName: string;
    shopType: ShopType;
    defaultLanguage: LanguageCode;
    currency: string;
    upiId: string;
    gstNumber: string;
    address: string;
    categories: string[];
    expenseCategories: string[];
    aiSettings: AISettings;
  }>
): ShopProfile {
  const current = getShopById(shopId);
  if (!current) throw new ValidationError('Shop not found.');

  db.prepare(`
    UPDATE shops SET
      name = ?,
      owner_name = ?,
      shop_type = ?,
      default_language = ?,
      currency = ?,
      upi_id = ?,
      gst_number = ?,
      address = ?,
      categories_json = ?,
      expense_categories_json = ?,
      ai_settings_json = ?
    WHERE id = ?
  `).run(
    updates.name?.trim() || current.name,
    updates.ownerName?.trim() || current.ownerName,
    updates.shopType || current.shopType,
    updates.defaultLanguage || current.defaultLanguage,
    updates.currency || current.currency,
    updates.upiId !== undefined ? updates.upiId.trim() : current.upiId,
    updates.gstNumber !== undefined ? updates.gstNumber.trim() : current.gstNumber,
    updates.address !== undefined ? updates.address.trim() : current.address,
    JSON.stringify(updates.categories ?? current.categories),
    JSON.stringify(updates.expenseCategories ?? current.expenseCategories),
    JSON.stringify(updates.aiSettings ?? current.aiSettings),
    shopId
  );

  return getShopById(shopId)!;
}

export function getProductsForShop(shopId: string): Product[] {
  const rows = db
    .prepare('SELECT * FROM products WHERE shop_id = ? ORDER BY name ASC')
    .all(shopId) as Array<Record<string, unknown>>;
  return rows.map(mapProductRow);
}

export function upsertProductForShop(
  shopId: string,
  input: {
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
  }
): Product {
  if (!input.name || !input.name.trim()) throw new ValidationError('Product name is required.');
  if (!Number.isFinite(input.sellingPrice) || input.sellingPrice <= 0) {
    throw new ValidationError('Selling price must be greater than zero.');
  }
  if (!Number.isFinite(input.stockQty) || input.stockQty < 0) {
    throw new ValidationError('Stock quantity cannot be negative.');
  }

  const now = new Date().toISOString();
  if (input.id) {
    const existing = db
      .prepare('SELECT id FROM products WHERE id = ? AND shop_id = ?')
      .get(input.id, shopId);
    if (!existing) throw new ValidationError('Product not found in this shop.');

    db.prepare(`
      UPDATE products SET
        name = ?, name_te = ?, name_hi = ?, sku = ?, category = ?, unit = ?,
        selling_price = ?, cost_price = ?, stock_qty = ?, low_stock_threshold = ?, updated_at = ?
      WHERE id = ? AND shop_id = ?
    `).run(
      input.name.trim(),
      (input.nameTe ?? '').trim(),
      (input.nameHi ?? '').trim(),
      (input.sku ?? '').trim(),
      (input.category ?? 'General').trim(),
      (input.unit ?? 'kg').trim(),
      round2(input.sellingPrice),
      round2(input.costPrice ?? input.sellingPrice * 0.85),
      round2(input.stockQty),
      round2(input.lowStockThreshold ?? 5),
      now,
      input.id,
      shopId
    );
    const updated = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(input.id, shopId) as Record<string, unknown>;
    return mapProductRow(updated);
  }

  const id = `prod-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO products (
      id, shop_id, name, name_te, name_hi, sku, category, unit,
      selling_price, cost_price, stock_qty, low_stock_threshold, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    shopId,
    input.name.trim(),
    (input.nameTe ?? '').trim(),
    (input.nameHi ?? '').trim(),
    (input.sku ?? `SKU-${Math.floor(100 + Math.random() * 900)}`).trim(),
    (input.category ?? 'General').trim(),
    (input.unit ?? 'kg').trim(),
    round2(input.sellingPrice),
    round2(input.costPrice ?? input.sellingPrice * 0.85),
    round2(input.stockQty),
    round2(input.lowStockThreshold ?? 5),
    now
  );
  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown>;
  return mapProductRow(created);
}

export function adjustProductStock(shopId: string, productId: string, deltaQty: number): Product {
  if (!Number.isFinite(deltaQty)) throw new ValidationError('Invalid stock adjustment.');
  const row = db
    .prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?')
    .get(productId, shopId) as Record<string, unknown> | undefined;
  if (!row) throw new ValidationError('Product not found.');
  const nextQty = Math.max(0, round2(Number(row.stock_qty) + deltaQty));
  const now = new Date().toISOString();
  db.prepare('UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ? AND shop_id = ?').run(
    nextQty,
    now,
    productId,
    shopId
  );
  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as Record<string, unknown>;
  return mapProductRow(updated);
}

export function deleteProductForShop(shopId: string, productId: string): void {
  const res = db.prepare('DELETE FROM products WHERE id = ? AND shop_id = ?').run(productId, shopId);
  if (res.changes === 0) throw new ValidationError('Product not found.');
}

export function getCustomersForShop(shopId: string): Customer[] {
  const rows = db
    .prepare('SELECT * FROM customers WHERE shop_id = ? ORDER BY udhar_balance DESC, name ASC')
    .all(shopId) as Array<Record<string, unknown>>;
  return rows.map(mapCustomerRow);
}

export function upsertCustomerForShop(
  shopId: string,
  input: {
    id?: string;
    name: string;
    phone?: string;
    address?: string;
  }
): Customer {
  if (!input.name || !input.name.trim()) throw new ValidationError('Customer name is required.');
  const now = new Date().toISOString();
  if (input.id) {
    const existing = db
      .prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?')
      .get(input.id, shopId);
    if (!existing) throw new ValidationError('Customer not found.');
    db.prepare('UPDATE customers SET name = ?, phone = ?, address = ? WHERE id = ? AND shop_id = ?').run(
      input.name.trim(),
      (input.phone ?? '').trim(),
      (input.address ?? '').trim(),
      input.id,
      shopId
    );
    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(input.id) as Record<string, unknown>;
    return mapCustomerRow(updated);
  }
  const id = `cust-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO customers (id, shop_id, name, phone, address, udhar_balance, last_reminder_at, created_at)
    VALUES (?, ?, ?, ?, ?, 0, NULL, ?)
  `).run(id, shopId, input.name.trim(), (input.phone ?? '').trim(), (input.address ?? '').trim(), now);
  const created = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Record<string, unknown>;
  return mapCustomerRow(created);
}

export function markReminderSent(shopId: string, customerId: string): Customer {
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE customers SET last_reminder_at = ? WHERE id = ? AND shop_id = ?')
    .run(now, customerId, shopId);
  if (res.changes === 0) throw new ValidationError('Customer not found.');
  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as Record<string, unknown>;
  return mapCustomerRow(updated);
}

export function getTransactionsForShop(shopId: string, limit = 150): Transaction[] {
  const txRows = db
    .prepare('SELECT * FROM transactions WHERE shop_id = ? ORDER BY transaction_date DESC, created_at DESC LIMIT ?')
    .all(shopId, limit) as Array<Record<string, unknown>>;

  const itemRows = db
    .prepare(`
      SELECT ti.* FROM transaction_items ti
      INNER JOIN transactions t ON t.id = ti.transaction_id
      WHERE t.shop_id = ?
    `)
    .all(shopId) as Array<Record<string, unknown>>;

  const itemsByTx = new Map<string, TransactionItem[]>();
  for (const r of itemRows) {
    const txId = String(r.transaction_id);
    const list = itemsByTx.get(txId) || [];
    list.push({
      id: String(r.id),
      transactionId: txId,
      productId: r.product_id ? String(r.product_id) : null,
      productName: String(r.product_name),
      quantity: Number(r.quantity),
      unit: String(r.unit),
      unitPrice: Number(r.unit_price),
      lineTotal: Number(r.line_total),
    });
    itemsByTx.set(txId, list);
  }

  return txRows.map((r) => ({
    id: String(r.id),
    shopId: String(r.shop_id),
    type: String(r.type) as TransactionType,
    invoiceNumber: String(r.invoice_number),
    customerId: r.customer_id ? String(r.customer_id) : null,
    customerName: String(r.customer_name ?? ''),
    paymentMethod: String(r.payment_method) as PaymentMethod,
    subtotal: Number(r.subtotal),
    totalAmount: Number(r.total_amount),
    category: String(r.category ?? ''),
    notes: String(r.notes ?? ''),
    source: (String(r.source) as Transaction['source']) || 'manual',
    transcript: String(r.transcript ?? ''),
    language: (String(r.language) as LanguageCode) || 'en',
    transactionDate: String(r.transaction_date),
    createdAt: String(r.created_at),
    items: itemsByTx.get(String(r.id)) || [],
  }));
}

export interface CreateTransactionInput {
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
  allowDuplicate?: boolean;
  items?: Array<{
    productId?: string | null;
    productName: string;
    quantity: number;
    unit?: string;
    unitPrice: number;
  }>;
}

export function createValidatedTransaction(
  shopId: string,
  input: CreateTransactionInput
): { transaction: Transaction; warnings: string[] } {
  const warnings: string[] = [];
  const txDate = input.transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(input.transactionDate)
    ? input.transactionDate
    : todayIsoDate();

  const itemsInput = Array.isArray(input.items) ? input.items : [];
  const validatedItems: Array<{
    productId: string | null;
    productName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    lineTotal: number;
  }> = [];

  for (const item of itemsInput) {
    const qty = Number(item.quantity);
    const price = Number(item.unitPrice);
    if (!item.productName || !item.productName.trim()) {
      throw new ValidationError('Each line item requires a product name.');
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new ValidationError(`Quantity for ${item.productName} must be positive.`);
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new ValidationError(`Unit price for ${item.productName} cannot be negative.`);
    }

    let matchedProd: Record<string, unknown> | undefined;
    if (item.productId) {
      matchedProd = db
        .prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?')
        .get(item.productId, shopId) as Record<string, unknown> | undefined;
    }
    if (!matchedProd) {
      const normalized = item.productName.trim().toLowerCase();
      matchedProd = db
        .prepare('SELECT * FROM products WHERE shop_id = ? AND (LOWER(name) = ? OR LOWER(name_te) = ? OR LOWER(name_hi) = ?)')
        .get(shopId, normalized, normalized, normalized) as Record<string, unknown> | undefined;
    }

    const lineTotal = round2(qty * price);
    validatedItems.push({
      productId: matchedProd ? String(matchedProd.id) : null,
      productName: matchedProd ? String(matchedProd.name) : item.productName.trim(),
      quantity: round2(qty),
      unit: (item.unit || (matchedProd ? String(matchedProd.unit) : 'pcs')).trim(),
      unitPrice: round2(price),
      lineTotal,
    });
  }

  let computedTotal = round2(validatedItems.reduce((sum, it) => sum + it.lineTotal, 0));
  if (validatedItems.length === 0) {
    const rawTotal = Number(input.totalAmount);
    if (!Number.isFinite(rawTotal) || rawTotal <= 0) {
      throw new ValidationError('Transaction amount must be greater than zero.');
    }
    computedTotal = round2(rawTotal);
  } else if (computedTotal <= 0 && input.totalAmount && input.totalAmount > 0) {
    // Handles cases where user specified lump-sum total (e.g. "5 kg rice for 250")
    computedTotal = round2(input.totalAmount);
    if (validatedItems.length === 1 && validatedItems[0].unitPrice === 0) {
      validatedItems[0].unitPrice = round2(computedTotal / validatedItems[0].quantity);
      validatedItems[0].lineTotal = computedTotal;
    }
  } else if (computedTotal <= 0) {
    throw new ValidationError('Computed transaction total must be greater than zero.');
  }

  let resolvedCustomerId: string | null = null;
  let resolvedCustomerName = (input.customerName || '').trim();

  if (input.customerId) {
    const cust = db
      .prepare('SELECT * FROM customers WHERE id = ? AND shop_id = ?')
      .get(input.customerId, shopId) as Record<string, unknown> | undefined;
    if (!cust) throw new ValidationError('Selected customer was not found in this shop.');
    resolvedCustomerId = String(cust.id);
    resolvedCustomerName = String(cust.name);
  } else if (resolvedCustomerName) {
    const cust = db
      .prepare('SELECT * FROM customers WHERE shop_id = ? AND LOWER(name) = ?')
      .get(shopId, resolvedCustomerName.toLowerCase()) as Record<string, unknown> | undefined;
    if (cust) {
      resolvedCustomerId = String(cust.id);
      resolvedCustomerName = String(cust.name);
    }
  }

  if ((input.type === 'udhar_sale' || input.type === 'repayment') && !resolvedCustomerId) {
    if (!resolvedCustomerName) {
      throw new ValidationError('Customer name is required for Udhar credit or repayment.');
    }
  }

  const paymentMethod: PaymentMethod =
    input.type === 'udhar_sale'
      ? 'credit'
      : input.paymentMethod === 'upi' || input.paymentMethod === 'credit'
      ? input.paymentMethod
      : 'cash';

  const primaryItemKey = validatedItems[0]?.productName?.toLowerCase() || input.category?.toLowerCase() || '';
  const fingerprint = `${input.type}|${computedTotal}|${resolvedCustomerName.toLowerCase()}|${primaryItemKey}|${txDate}`;

  if (!input.allowDuplicate) {
    const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const dupRow = db
      .prepare('SELECT id FROM transactions WHERE shop_id = ? AND fingerprint = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 1')
      .get(shopId, fingerprint, threeMinutesAgo) as { id: string } | undefined;
    if (dupRow) {
      const fullTxs = getTransactionsForShop(shopId, 20);
      const match = fullTxs.find((t) => t.id === dupRow.id);
      if (match) {
        throw new DuplicateTransactionError(
          'A matching transaction was recorded within the last 3 minutes.',
          match
        );
      }
    }
  }

  const txId = `tx-${crypto.randomUUID().slice(0, 10)}`;
  const prefix =
    input.type === 'expense' ? 'EXP' : input.type === 'repayment' ? 'PAY' : 'INV';
  const countRow = db
    .prepare('SELECT COUNT(*) as cnt FROM transactions WHERE shop_id = ?')
    .get(shopId) as { cnt: number };
  const invoiceNumber = `${prefix}-${1001 + Number(countRow.cnt)}`;
  const now = new Date().toISOString();

  db.transaction(() => {
    // Auto-create customer on confirmed Udhar sale if unknown was confirmed
    if ((input.type === 'udhar_sale' || input.type === 'repayment') && !resolvedCustomerId && resolvedCustomerName) {
      const newCustId = `cust-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO customers (id, shop_id, name, phone, address, udhar_balance, last_reminder_at, created_at)
        VALUES (?, ?, ?, '', '', 0, NULL, ?)
      `).run(newCustId, shopId, resolvedCustomerName, now);
      resolvedCustomerId = newCustId;
      warnings.push(`Created new customer record for ${resolvedCustomerName}.`);
    }

    db.prepare(`
      INSERT INTO transactions (
        id, shop_id, type, invoice_number, customer_id, customer_name, payment_method,
        subtotal, total_amount, category, notes, source, transcript, language,
        fingerprint, transaction_date, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      txId,
      shopId,
      input.type,
      invoiceNumber,
      resolvedCustomerId,
      resolvedCustomerName || (input.type === 'expense' ? '' : 'Walk-in Customer'),
      paymentMethod,
      computedTotal,
      computedTotal,
      (input.category || (input.type === 'expense' ? 'Other' : input.type === 'repayment' ? 'Udhar Repayment' : 'Sales')).trim(),
      (input.notes || '').trim(),
      input.source || 'manual',
      (input.transcript || '').trim(),
      input.language || 'en',
      fingerprint,
      txDate,
      now
    );

    const insertItem = db.prepare(`
      INSERT INTO transaction_items (
        id, transaction_id, shop_id, product_id, product_name, quantity, unit, unit_price, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of validatedItems) {
      insertItem.run(
        `txi-${crypto.randomUUID().slice(0, 8)}`,
        txId,
        shopId,
        item.productId,
        item.productName,
        item.quantity,
        item.unit,
        item.unitPrice,
        item.lineTotal
      );

      if ((input.type === 'sale' || input.type === 'udhar_sale') && item.productId) {
        const prod = db
          .prepare('SELECT stock_qty, name, low_stock_threshold FROM products WHERE id = ? AND shop_id = ?')
          .get(item.productId, shopId) as
          | { stock_qty: number; name: string; low_stock_threshold: number }
          | undefined;
        if (prod) {
          if (prod.stock_qty < item.quantity) {
            warnings.push(
              `Stock for ${prod.name} was ${prod.stock_qty}, adjusted down to 0.`
            );
          }
          const updatedStock = Math.max(0, round2(prod.stock_qty - item.quantity));
          db.prepare('UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ? AND shop_id = ?').run(
            updatedStock,
            now,
            item.productId,
            shopId
          );
          if (updatedStock <= prod.low_stock_threshold) {
            warnings.push(`Low stock alert: ${prod.name} has ${updatedStock} left.`);
          }
        }
      }
    }

    if (input.type === 'udhar_sale' && resolvedCustomerId) {
      db.prepare('UPDATE customers SET udhar_balance = ROUND(udhar_balance + ?, 2) WHERE id = ? AND shop_id = ?').run(
        computedTotal,
        resolvedCustomerId,
        shopId
      );
    } else if (input.type === 'repayment' && resolvedCustomerId) {
      const cust = db
        .prepare('SELECT udhar_balance, name FROM customers WHERE id = ? AND shop_id = ?')
        .get(resolvedCustomerId, shopId) as { udhar_balance: number; name: string } | undefined;
      if (cust && computedTotal > cust.udhar_balance) {
        warnings.push(
          `Payment ₹${computedTotal} exceeded ${cust.name}'s pending balance ₹${cust.udhar_balance}; balance cleared to ₹0.`
        );
      }
      db.prepare('UPDATE customers SET udhar_balance = MAX(0, ROUND(udhar_balance - ?, 2)) WHERE id = ? AND shop_id = ?').run(
        computedTotal,
        resolvedCustomerId,
        shopId
      );
    }
  })();

  const createdTx = getTransactionsForShop(shopId, 20).find((t) => t.id === txId);
  if (!createdTx) throw new Error('Transaction creation failed.');
  return { transaction: createdTx, warnings };
}

export function deleteTransactionForShop(shopId: string, txId: string): void {
  const tx = db
    .prepare('SELECT * FROM transactions WHERE id = ? AND shop_id = ?')
    .get(txId, shopId) as Record<string, unknown> | undefined;
  if (!tx) throw new ValidationError('Transaction not found.');

  const items = db
    .prepare('SELECT * FROM transaction_items WHERE transaction_id = ? AND shop_id = ?')
    .all(txId, shopId) as Array<Record<string, unknown>>;

  db.transaction(() => {
    const type = String(tx.type);
    const total = Number(tx.total_amount);
    const custId = tx.customer_id ? String(tx.customer_id) : null;

    if (type === 'sale' || type === 'udhar_sale') {
      for (const it of items) {
        if (it.product_id) {
          db.prepare('UPDATE products SET stock_qty = ROUND(stock_qty + ?, 2) WHERE id = ? AND shop_id = ?').run(
            Number(it.quantity),
            String(it.product_id),
            shopId
          );
        }
      }
    }
    if (type === 'udhar_sale' && custId) {
      db.prepare('UPDATE customers SET udhar_balance = MAX(0, ROUND(udhar_balance - ?, 2)) WHERE id = ? AND shop_id = ?').run(
        total,
        custId,
        shopId
      );
    } else if (type === 'repayment' && custId) {
      db.prepare('UPDATE customers SET udhar_balance = ROUND(udhar_balance + ?, 2) WHERE id = ? AND shop_id = ?').run(
        total,
        custId,
        shopId
      );
    }

    db.prepare('DELETE FROM transactions WHERE id = ? AND shop_id = ?').run(txId, shopId);
  })();
}

export function logVoiceInteraction(
  shopId: string,
  entry: {
    language: LanguageCode;
    rawTranscript: string;
    aiSummary: string;
    intent: string;
    confidence: number;
    status: VoiceLogEntry['status'];
  }
): VoiceLogEntry {
  const id = `vlog-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO voice_logs (id, shop_id, language, raw_transcript, ai_summary, intent, confidence, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    shopId,
    entry.language,
    entry.rawTranscript,
    entry.aiSummary,
    entry.intent,
    entry.confidence,
    entry.status,
    now
  );
  return {
    id,
    language: entry.language,
    rawTranscript: entry.rawTranscript,
    aiSummary: entry.aiSummary,
    intent: entry.intent,
    confidence: entry.confidence,
    status: entry.status,
    createdAt: now,
  };
}

export function getVoiceLogsForShop(shopId: string, limit = 25): VoiceLogEntry[] {
  const rows = db
    .prepare('SELECT * FROM voice_logs WHERE shop_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(shopId, limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    language: String(r.language) as LanguageCode,
    rawTranscript: String(r.raw_transcript),
    aiSummary: String(r.ai_summary),
    intent: String(r.intent),
    confidence: Number(r.confidence),
    status: String(r.status) as VoiceLogEntry['status'],
    createdAt: String(r.created_at),
  }));
}

export function getDashboardSummary(shopId: string): DashboardSummary {
  const today = todayIsoDate();
  const products = getProductsForShop(shopId);
  const customers = getCustomersForShop(shopId);
  const transactions = getTransactionsForShop(shopId, 500);

  let todaySales = 0;
  let todayExpenses = 0;
  let todayUdharGiven = 0;
  let todayRepayments = 0;

  for (const tx of transactions) {
    if (tx.transactionDate !== today) continue;
    if (tx.type === 'sale') todaySales += tx.totalAmount;
    else if (tx.type === 'udhar_sale') {
      todaySales += tx.totalAmount;
      todayUdharGiven += tx.totalAmount;
    } else if (tx.type === 'expense') todayExpenses += tx.totalAmount;
    else if (tx.type === 'repayment') todayRepayments += tx.totalAmount;
  }

  // Estimate profit: ~18% gross margin on sales minus today's expenses, or exact cost-price margin when items match
  const productMap = new Map(products.map((p) => [p.id, p]));
  let todayCost = 0;
  let trackedSalesRevenue = 0;
  for (const tx of transactions) {
    if (tx.transactionDate !== today) continue;
    if (tx.type === 'sale' || tx.type === 'udhar_sale') {
      for (const it of tx.items) {
        if (it.productId && productMap.has(it.productId)) {
          const p = productMap.get(it.productId)!;
          todayCost += p.costPrice * it.quantity;
          trackedSalesRevenue += it.lineTotal;
        }
      }
    }
  }
  const untrackedSales = Math.max(0, todaySales - trackedSalesRevenue);
  const estimatedGrossProfit =
    (trackedSalesRevenue - todayCost) + untrackedSales * 0.18;
  const estimatedProfitToday = round2(estimatedGrossProfit - todayExpenses);

  const totalOutstandingUdhar = round2(
    customers.reduce((acc, c) => acc + c.udharBalance, 0)
  );
  const lowStockCount = products.filter((p) => p.stockQty <= p.lowStockThreshold).length;

  const dailyTrend: DashboardSummary['dailyTrend'] = [];
  for (let i = 6; i >= 0; i--) {
    const dateStr = daysAgoIsoDate(i);
    const dObj = new Date(`${dateStr}T00:00:00`);
    const label = dObj.toLocaleDateString('en-IN', { weekday: 'short' });
    let daySales = 0;
    let dayExp = 0;
    let dayUdhar = 0;
    for (const tx of transactions) {
      if (tx.transactionDate !== dateStr) continue;
      if (tx.type === 'sale') daySales += tx.totalAmount;
      else if (tx.type === 'udhar_sale') {
        daySales += tx.totalAmount;
        dayUdhar += tx.totalAmount;
      } else if (tx.type === 'expense') dayExp += tx.totalAmount;
    }
    dailyTrend.push({
      date: dateStr,
      label,
      sales: round2(daySales),
      expenses: round2(dayExp),
      udhar: round2(dayUdhar),
    });
  }

  return {
    todaySales: round2(todaySales),
    todayExpenses: round2(todayExpenses),
    todayUdharGiven: round2(todayUdharGiven),
    todayRepayments: round2(todayRepayments),
    estimatedProfitToday,
    totalOutstandingUdhar,
    lowStockCount,
    totalProducts: products.length,
    totalCustomers: customers.length,
    dailyTrend,
  };
}

export function generateReportForShop(
  shopId: string,
  period: 'daily' | 'weekly' | 'monthly' | 'custom',
  customStart?: string,
  customEnd?: string
): ReportSummary {
  const endDate =
    period === 'custom' && customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd)
      ? customEnd
      : todayIsoDate();

  let startDate = endDate;
  if (period === 'weekly') {
    startDate = daysAgoIsoDate(6);
  } else if (period === 'monthly') {
    const now = new Date();
    startDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  } else if (period === 'custom' && customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart)) {
    startDate = customStart;
  }

  const transactions = getTransactionsForShop(shopId, 1000).filter(
    (tx) => tx.transactionDate >= startDate && tx.transactionDate <= endDate
  );
  const products = getProductsForShop(shopId);
  const productMap = new Map(products.map((p) => [p.id, p]));

  let totalSales = 0;
  let cashSales = 0;
  let upiSales = 0;
  let creditSales = 0;
  let repaymentsCollected = 0;
  let totalExpenses = 0;
  let trackedCost = 0;
  let trackedRev = 0;

  const productAgg = new Map<string, { productName: string; quantity: number; unit: string; revenue: number }>();
  const expenseAgg = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type === 'sale' || tx.type === 'udhar_sale') {
      totalSales += tx.totalAmount;
      if (tx.type === 'udhar_sale' || tx.paymentMethod === 'credit') creditSales += tx.totalAmount;
      else if (tx.paymentMethod === 'upi') upiSales += tx.totalAmount;
      else cashSales += tx.totalAmount;

      for (const it of tx.items) {
        const key = it.productName.toLowerCase();
        const existing = productAgg.get(key) || {
          productName: it.productName,
          quantity: 0,
          unit: it.unit,
          revenue: 0,
        };
        existing.quantity = round2(existing.quantity + it.quantity);
        existing.revenue = round2(existing.revenue + it.lineTotal);
        productAgg.set(key, existing);

        if (it.productId && productMap.has(it.productId)) {
          trackedCost += productMap.get(it.productId)!.costPrice * it.quantity;
          trackedRev += it.lineTotal;
        }
      }
    } else if (tx.type === 'repayment') {
      repaymentsCollected += tx.totalAmount;
    } else if (tx.type === 'expense') {
      totalExpenses += tx.totalAmount;
      const cat = tx.category || 'Other';
      expenseAgg.set(cat, round2((expenseAgg.get(cat) || 0) + tx.totalAmount));
    }
  }

  const untracked = Math.max(0, totalSales - trackedRev);
  const estimatedGrossProfit = (trackedRev - trackedCost) + untracked * 0.18;
  const estimatedProfit = round2(estimatedGrossProfit - totalExpenses);

  const topProducts = Array.from(productAgg.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  const expensesByCategory = Array.from(expenseAgg.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  return {
    period,
    startDate,
    endDate,
    totalSales: round2(totalSales),
    cashSales: round2(cashSales),
    upiSales: round2(upiSales),
    creditSales: round2(creditSales),
    repaymentsCollected: round2(repaymentsCollected),
    totalExpenses: round2(totalExpenses),
    estimatedProfit,
    transactionCount: transactions.length,
    topProducts,
    expensesByCategory,
  };
}

export function getShopSnapshot(shopId: string): ShopSnapshot {
  const shop = getShopById(shopId);
  if (!shop) throw new ValidationError('Shop not found.');
  return {
    shop,
    products: getProductsForShop(shopId),
    customers: getCustomersForShop(shopId),
    transactions: getTransactionsForShop(shopId, 150),
    dashboard: getDashboardSummary(shopId),
    voiceLogs: getVoiceLogsForShop(shopId, 25),
  };
}
