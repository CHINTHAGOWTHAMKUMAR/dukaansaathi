import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  adjustProductStock,
  createSession,
  createValidatedTransaction,
  deleteProductForShop,
  deleteSession,
  deleteTransactionForShop,
  DuplicateTransactionError,
  generateReportForShop,
  getCustomersForShop,
  getDashboardSummary,
  getProductsForShop,
  getShopById,
  getShopByPhone,
  getShopSnapshot,
  initDatabase,
  listDemoShops,
  logVoiceInteraction,
  markReminderSent,
  registerNewShop,
  seedKiranaDemoShop,
  updateShopProfile,
  upsertCustomerForShop,
  upsertProductForShop,
  ValidationError,
  verifyPin,
  verifySessionToken,
} from './server/db.ts';
import {
  generateBusinessInsightsWithGemini,
  synthesizeSpeechWithGemini,
  transcribeAudioWithGemini,
  understandShopkeeperUtterance,
} from './server/ai.ts';
import type { LanguageCode, ProposedTransaction } from './src/types.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));

interface AuthenticatedRequest extends Request {
  shopId?: string;
  authToken?: string;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to your shop.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const shopId = verifySessionToken(token);
  if (!shopId) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.shopId = shopId;
  req.authToken = token;
  next();
}

function handleRouteError(err: unknown, res: Response): void {
  if (err instanceof DuplicateTransactionError) {
    res.status(409).json({
      error: err.message,
      duplicateDetected: true,
      existingTransaction: err.existingTransaction,
    });
    return;
  }
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.issues.map((i) => i.message).join(', ') });
    return;
  }
  let message = err instanceof Error ? err.message : 'Unexpected server error.';
  try {
    const parsed = JSON.parse(message);
    if (parsed?.error?.message) message = String(parsed.error.message);
  } catch {
    // Keep message as-is
  }
  console.error('API Error:', err);
  res.status(500).json({ error: message });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Auth & Demo Entry
app.get('/api/auth/demo-shops', (_req, res) => {
  res.json({ shops: listDemoShops() });
});

app.post('/api/auth/demo-login', (req, res) => {
  try {
    const schema = z.object({ shopId: z.string().min(1).optional() });
    const { shopId } = schema.parse(req.body ?? {});
    const targetId = shopId || 'shop-demo-kirana';
    const shop = getShopById(targetId);
    if (!shop || !shop.isDemo) {
      res.status(404).json({ error: 'Demo shop not found.' });
      return;
    }
    const token = createSession(shop.id);
    const snapshot = getShopSnapshot(shop.id);
    res.json({ token, snapshot });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const schema = z.object({
      phone: z.string().min(4),
      pin: z.string().min(4),
    });
    const { phone, pin } = schema.parse(req.body);
    const found = getShopByPhone(phone);
    if (!found || !verifyPin(pin, found.pinHash)) {
      res.status(401).json({ error: 'Invalid phone number or PIN.' });
      return;
    }
    const token = createSession(found.shop.id);
    const snapshot = getShopSnapshot(found.shop.id);
    res.json({ token, snapshot });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/auth/register', (req, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100),
      ownerName: z.string().min(2).max(80),
      phone: z.string().min(6).max(20),
      pin: z.string().min(4).max(12),
      shopType: z.enum(['kirana', 'grocery', 'vegetable', 'pharmacy', 'stationery', 'general']),
      defaultLanguage: z.enum(['te', 'hi', 'en']),
      address: z.string().optional(),
      upiId: z.string().optional(),
      seedStarterItems: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const shop = registerNewShop(body);
    const token = createSession(shop.id);
    const snapshot = getShopSnapshot(shop.id);
    res.status(201).json({ token, snapshot });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authToken) deleteSession(req.authToken);
  res.json({ ok: true });
});

// Snapshot & Shop Settings
app.get('/api/shop/snapshot', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const snapshot = getShopSnapshot(req.shopId!);
    res.json({ snapshot });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.put('/api/shop/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100).optional(),
      ownerName: z.string().min(2).max(80).optional(),
      shopType: z.enum(['kirana', 'grocery', 'vegetable', 'pharmacy', 'stationery', 'general']).optional(),
      defaultLanguage: z.enum(['te', 'hi', 'en']).optional(),
      currency: z.string().min(1).max(10).optional(),
      upiId: z.string().max(80).optional(),
      gstNumber: z.string().max(30).optional(),
      address: z.string().max(240).optional(),
      categories: z.array(z.string().min(1)).optional(),
      expenseCategories: z.array(z.string().min(1)).optional(),
      aiSettings: z
        .object({
          requireConfirmation: z.boolean(),
          voiceReplyEnabled: z.boolean(),
          confidenceThreshold: z.number().min(0.2).max(0.95),
          modelName: z.string().min(1),
        })
        .optional(),
    });
    const parsed = schema.parse(req.body);
    const shop = updateShopProfile(req.shopId!, parsed);
    res.json({ shop });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/demo/reset', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const shop = getShopById(req.shopId!);
    if (!shop || !shop.isDemo) {
      res.status(400).json({ error: 'Demo reset is only available for demo shops.' });
      return;
    }
    if (shop.id === 'shop-demo-kirana') {
      seedKiranaDemoShop();
    }
    const snapshot = getShopSnapshot(shop.id);
    res.json({ snapshot });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// Products / Inventory
app.post('/api/products', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().min(1).max(120),
      nameTe: z.string().max(120).optional(),
      nameHi: z.string().max(120).optional(),
      sku: z.string().max(40).optional(),
      category: z.string().max(60).optional(),
      unit: z.string().max(20).optional(),
      sellingPrice: z.number().positive(),
      costPrice: z.number().min(0).optional(),
      stockQty: z.number().min(0),
      lowStockThreshold: z.number().min(0).optional(),
    });
    const body = schema.parse(req.body);
    const product = upsertProductForShop(req.shopId!, body);
    res.json({ product, snapshot: getShopSnapshot(req.shopId!) });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/products/:id/stock', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({ deltaQty: z.number() });
    const { deltaQty } = schema.parse(req.body);
    const product = adjustProductStock(req.shopId!, String(req.params.id), deltaQty);
    res.json({ product, snapshot: getShopSnapshot(req.shopId!) });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.delete('/api/products/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    deleteProductForShop(req.shopId!, String(req.params.id));
    res.json({ snapshot: getShopSnapshot(req.shopId!) });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// Customers / Udhar
app.post('/api/customers', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().min(1).max(100),
      phone: z.string().max(20).optional(),
      address: z.string().max(200).optional(),
    });
    const body = schema.parse(req.body);
    const customer = upsertCustomerForShop(req.shopId!, body);
    res.json({ customer, snapshot: getShopSnapshot(req.shopId!) });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/customers/:id/remind', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const customer = markReminderSent(req.shopId!, String(req.params.id));
    res.json({ customer, snapshot: getShopSnapshot(req.shopId!) });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// Transactions (Sales, Udhar, Repayments, Expenses)
app.post('/api/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      type: z.enum(['sale', 'udhar_sale', 'repayment', 'expense']),
      customerId: z.string().nullable().optional(),
      customerName: z.string().optional(),
      paymentMethod: z.enum(['cash', 'upi', 'credit']).optional(),
      category: z.string().optional(),
      notes: z.string().optional(),
      source: z.enum(['voice', 'manual', 'ai_assistant']).optional(),
      transcript: z.string().optional(),
      language: z.enum(['te', 'hi', 'en']).optional(),
      transactionDate: z.string().optional(),
      totalAmount: z.number().optional(),
      allowDuplicate: z.boolean().optional(),
      items: z
        .array(
          z.object({
            productId: z.string().nullable().optional(),
            productName: z.string().min(1),
            quantity: z.number().positive(),
            unit: z.string().optional(),
            unitPrice: z.number().min(0),
          })
        )
        .optional(),
    });
    const body = schema.parse(req.body);
    const result = createValidatedTransaction(req.shopId!, body);
    res.status(201).json({
      transaction: result.transaction,
      warnings: result.warnings,
      snapshot: getShopSnapshot(req.shopId!),
    });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.delete('/api/transactions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    deleteTransactionForShop(req.shopId!, String(req.params.id));
    res.json({ snapshot: getShopSnapshot(req.shopId!) });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// Reports
app.get('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const period = (String(req.query.period || 'daily') as 'daily' | 'weekly' | 'monthly' | 'custom');
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
    const report = generateReportForShop(req.shopId!, period, startDate, endDate);
    res.json({ report });
  } catch (err) {
    handleRouteError(err, res);
  }
});

// Gemini AI Endpoints
app.post('/api/ai/transcribe', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      audioBase64: z.string().min(10),
      mimeType: z.string().min(3),
      language: z.enum(['te', 'hi', 'en']).default('te'),
      pendingTransaction: z.any().nullable().optional(),
    });
    const body = schema.parse(req.body);
    const { transcript } = await transcribeAudioWithGemini(
      body.audioBase64,
      body.mimeType,
      body.language
    );

    if (!transcript) {
      res.status(422).json({
        error: 'Could not detect clear speech in the recording. Please speak closer to the mic or type your command.',
      });
      return;
    }

    const shop = getShopById(req.shopId!)!;
    const products = getProductsForShop(req.shopId!);
    const customers = getCustomersForShop(req.shopId!);
    const dashboard = getDashboardSummary(req.shopId!);
    const monthlyReport = generateReportForShop(req.shopId!, 'monthly');

    const understanding = await understandShopkeeperUtterance({
      transcript,
      language: body.language,
      shop,
      products,
      customers,
      dashboard,
      monthlyReport,
      pendingTransaction: (body.pendingTransaction as ProposedTransaction | null) ?? null,
    });

    const logStatus = understanding.needsConfirmation
      ? 'pending_confirm'
      : understanding.intent === 'clarify'
      ? 'clarification'
      : 'answered';

    logVoiceInteraction(req.shopId!, {
      language: body.language as LanguageCode,
      rawTranscript: transcript,
      aiSummary: understanding.summary,
      intent: understanding.intent,
      confidence: understanding.confidence,
      status: logStatus,
    });

    res.json({ transcript, understanding });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/ai/understand', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      transcript: z.string().min(1).max(1500),
      language: z.enum(['te', 'hi', 'en']).default('te'),
      speechConfidence: z.number().min(0).max(1).optional(),
      pendingTransaction: z.any().nullable().optional(),
    });
    const body = schema.parse(req.body);
    const shop = getShopById(req.shopId!)!;
    const products = getProductsForShop(req.shopId!);
    const customers = getCustomersForShop(req.shopId!);
    const dashboard = getDashboardSummary(req.shopId!);
    const monthlyReport = generateReportForShop(req.shopId!, 'monthly');

    const understanding = await understandShopkeeperUtterance({
      transcript: body.transcript,
      language: body.language,
      shop,
      products,
      customers,
      dashboard,
      monthlyReport,
      pendingTransaction: (body.pendingTransaction as ProposedTransaction | null) ?? null,
      speechConfidence: body.speechConfidence,
    });

    const logStatus = understanding.needsConfirmation
      ? 'pending_confirm'
      : understanding.intent === 'clarify'
      ? 'clarification'
      : 'answered';

    logVoiceInteraction(req.shopId!, {
      language: body.language as LanguageCode,
      rawTranscript: body.transcript,
      aiSummary: understanding.summary,
      intent: understanding.intent,
      confidence: understanding.confidence,
      status: logStatus,
    });

    res.json({ understanding });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/ai/tts', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      text: z.string().min(1).max(800),
      language: z.enum(['te', 'hi', 'en']).default('te'),
    });
    const body = schema.parse(req.body);
    const audio = await synthesizeSpeechWithGemini(body.text, body.language);
    res.json(audio);
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.post('/api/ai/insights', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      language: z.enum(['te', 'hi', 'en']).default('en'),
    });
    const body = schema.parse(req.body ?? {});
    const shop = getShopById(req.shopId!)!;
    const products = getProductsForShop(req.shopId!);
    const customers = getCustomersForShop(req.shopId!);
    const dashboard = getDashboardSummary(req.shopId!);
    const monthlyReport = generateReportForShop(req.shopId!, 'monthly');

    const insights = await generateBusinessInsightsWithGemini({
      language: body.language,
      shop,
      dashboard,
      products,
      customers,
      monthlyReport,
    });
    res.json({ insights });
  } catch (err) {
    handleRouteError(err, res);
  }
});

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer(): Promise<void> {
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isDevFlag = process.argv.includes('--dev');
  const useStaticDist = !isDevFlag && fs.existsSync(distIndex);

  if (useStaticDist) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`DukaanSaathi server listening on http://0.0.0.0:${port} (${useStaticDist ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DukaanSaathi server:', err);
  process.exit(1);
});
