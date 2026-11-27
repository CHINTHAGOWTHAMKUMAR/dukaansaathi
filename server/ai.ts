import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AIUnderstandingResult,
  BusinessInsightResult,
  Customer,
  DashboardSummary,
  LanguageCode,
  Product,
  ProposedTransaction,
  ReportSummary,
  ShopProfile,
} from '../src/types.ts';
import { todayIsoDate } from './db.ts';

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('429') ||
    msg.includes('high demand') ||
    msg.includes('ECONNRESET')
  );
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isTransientError(err)) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  en: 'English',
};

export async function transcribeAudioWithGemini(
  base64Audio: string,
  mimeType: string,
  preferredLanguage: LanguageCode
): Promise<{ transcript: string }> {
  const ai = getAIClient();
  const cleanBase64 = base64Audio.includes(',') ? base64Audio.split(',')[1] : base64Audio;

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || 'audio/webm',
              data: cleanBase64,
            },
          },
          {
            text: `Transcribe this Indian retail shopkeeper's voice command verbatim. The speaker may speak in ${LANGUAGE_LABELS[preferredLanguage]}, Telugu, Hindi, Indian English, or code-switched Tenglish/Hinglish. Preserve numbers, quantities, weights (kg, g, litre, packet), rupee amounts, product names, and customer names accurately. Return only the transcribed text.`,
          },
        ],
      },
    })
  );

  const transcript = (response.text ?? '').trim();
  return { transcript };
}

export async function understandShopkeeperUtterance(params: {
  transcript: string;
  language: LanguageCode;
  shop: ShopProfile;
  products: Product[];
  customers: Customer[];
  dashboard: DashboardSummary;
  monthlyReport: ReportSummary;
  pendingTransaction: ProposedTransaction | null;
  speechConfidence?: number;
}): Promise<AIUnderstandingResult> {
  const ai = getAIClient();
  const {
    transcript,
    language,
    shop,
    products,
    customers,
    dashboard,
    monthlyReport,
    pendingTransaction,
    speechConfidence,
  } = params;

  const catalogCompact = products.slice(0, 60).map((p) => ({
    id: p.id,
    name: p.name,
    nameTe: p.nameTe,
    nameHi: p.nameHi,
    unit: p.unit,
    sellingPrice: p.sellingPrice,
    stockQty: p.stockQty,
    lowStockThreshold: p.lowStockThreshold,
  }));

  const customersCompact = customers.slice(0, 60).map((c) => ({
    id: c.id,
    name: c.name,
    udharBalance: c.udharBalance,
  }));

  const lowStockList = products
    .filter((p) => p.stockQty <= p.lowStockThreshold)
    .map((p) => `${p.name} (${p.stockQty} ${p.unit} left, threshold ${p.lowStockThreshold})`);

  const systemInstruction = `You are DukaanSaathi, an expert multilingual AI retail assistant for small Indian shopkeepers.
You are serving "${shop.name}" (type: ${shop.shopType}, currency: ${shop.currency}).
Selected assistant reply language: ${LANGUAGE_LABELS[language]}. You MUST write "assistantReply" and "clarificationQuestion" in ${LANGUAGE_LABELS[language]}. Write "summary" in clear concise English (or bilingual if helpful) so it serves as an automatic transaction summary.

Today's date is ${todayIsoDate()}.
Available expense categories: ${shop.expenseCategories.join(', ')}.
Available product categories: ${shop.categories.join(', ')}.

CRITICAL FINANCIAL SAFETY RULES:
1. NEVER invent missing quantities, prices, amounts, or customer names.
2. If the user states a sale like "5 kg rice sold for 250 rupees" ("ఐదు కిలోల బియ్యం అమ్మాను, 250 రూపాయలు"), set quantity=5, unit="kg", totalAmount=250, unitPrice=50 (250/5), lineTotal=250.
3. If the user states a product and quantity WITHOUT an amount/price, look up the product in the catalog:
   - If matched in catalog, compute unitPrice = catalog sellingPrice and totalAmount = quantity * sellingPrice, and ask for confirmation ("Record sale of ... for ₹...?").
   - If NOT in catalog and no price was spoken, DO NOT invent a price! Set intent="clarify", missingFields=["unitPrice"], and ask for the price in ${LANGUAGE_LABELS[language]}.
4. If the user states a noisy/ambiguous utterance or speechConfidence (${speechConfidence ?? 1}) < 0.45 and intent is unclear, set intent="clarify" and politely ask the user to repeat or confirm the amount/item.
5. For ALL financial mutations (record_sale, record_udhar_sale, record_repayment, record_expense), set needsConfirmation=true and ask a short, natural confirmation question in ${LANGUAGE_LABELS[language]} (e.g., in Telugu: "మీరు 5 కిలోల బియ్యాన్ని ₹250కి అమ్మినట్లు నమోదు చేయనా?").
6. If there is an active PENDING TRANSACTION (${pendingTransaction ? JSON.stringify(pendingTransaction) : 'none'}) and the user says an affirmation ("అవును", "హా", "हाँ", "yes", "ok", "confirm", "save", "సరే", "ठीक है"), set intent="confirm_pending", needsConfirmation=false. If they say no/cancel ("వద్దు", "नहीं", "no", "cancel"), set intent="cancel_pending".
7. For queries ("What are today's total sales?", "Show products running low", "Generate this month's report", "Who owes Udhar?"), use ONLY the verified real numbers provided in the live shop context below. Never fabricate figures!`;

  const userPayload = {
    utterance: transcript,
    speechConfidence: speechConfidence ?? 1,
    pendingTransaction,
    liveShopContext: {
      todaySales: dashboard.todaySales,
      todayExpenses: dashboard.todayExpenses,
      todayUdharGiven: dashboard.todayUdharGiven,
      todayRepayments: dashboard.todayRepayments,
      estimatedProfitToday: dashboard.estimatedProfitToday,
      totalOutstandingUdhar: dashboard.totalOutstandingUdhar,
      lowStockItems: lowStockList,
      thisMonthReport: {
        startDate: monthlyReport.startDate,
        endDate: monthlyReport.endDate,
        totalSales: monthlyReport.totalSales,
        totalExpenses: monthlyReport.totalExpenses,
        estimatedProfit: monthlyReport.estimatedProfit,
        creditSales: monthlyReport.creditSales,
        repaymentsCollected: monthlyReport.repaymentsCollected,
      },
      products: catalogCompact,
      customers: customersCompact,
    },
  };

  const primaryModel = shop.aiSettings?.modelName || 'gemini-4-hydrogen';
  const schemaConfig = {
    systemInstruction,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        intent: {
          type: Type.STRING,
          description:
            'One of: record_sale, record_udhar_sale, record_repayment, record_expense, query_sales, query_low_stock, query_udhar, generate_report, add_product, add_customer, confirm_pending, cancel_pending, clarify, unknown',
        },
        confidence: { type: Type.NUMBER },
        detectedLanguage: { type: Type.STRING },
        summary: {
          type: Type.STRING,
          description: 'Concise automatic AI summary of the transcribed utterance and extracted intent.',
        },
        assistantReply: {
          type: Type.STRING,
          description: 'Natural conversational response in the user selected language.',
        },
        needsConfirmation: { type: Type.BOOLEAN },
        missingFields: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        clarificationQuestion: { type: Type.STRING },
        proposedTransaction: {
          type: Type.OBJECT,
          nullable: true,
          properties: {
            type: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  productName: { type: Type.STRING },
                  matchedProductId: { type: Type.STRING, nullable: true },
                  quantity: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                  unitPrice: { type: Type.NUMBER },
                  lineTotal: { type: Type.NUMBER },
                  isUnknownProduct: { type: Type.BOOLEAN },
                },
              },
            },
            customerName: { type: Type.STRING },
            matchedCustomerId: { type: Type.STRING, nullable: true },
            isUnknownCustomer: { type: Type.BOOLEAN },
            totalAmount: { type: Type.NUMBER },
            paymentMethod: { type: Type.STRING },
            expenseCategory: { type: Type.STRING },
            notes: { type: Type.STRING },
            date: { type: Type.STRING },
          },
        },
        proposedProduct: {
          type: Type.OBJECT,
          nullable: true,
          properties: {
            name: { type: Type.STRING },
            nameTe: { type: Type.STRING },
            nameHi: { type: Type.STRING },
            category: { type: Type.STRING },
            unit: { type: Type.STRING },
            sellingPrice: { type: Type.NUMBER },
            costPrice: { type: Type.NUMBER },
            stockQty: { type: Type.NUMBER },
            lowStockThreshold: { type: Type.NUMBER },
          },
        },
        proposedCustomer: {
          type: Type.OBJECT,
          nullable: true,
          properties: {
            name: { type: Type.STRING },
            phone: { type: Type.STRING },
            address: { type: Type.STRING },
          },
        },
        queryResult: {
          type: Type.OBJECT,
          nullable: true,
          properties: {
            title: { type: Type.STRING },
            metrics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  value: { type: Type.STRING },
                },
              },
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  detail: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
      required: [
        'intent',
        'confidence',
        'detectedLanguage',
        'summary',
        'assistantReply',
        'needsConfirmation',
        'missingFields',
        'clarificationQuestion',
      ],
    },
  };

  let response;
  try {
    response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: primaryModel,
        contents: JSON.stringify(userPayload),
        config: {
          ...schemaConfig,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );
  } catch (err) {
    if (isTransientError(err) && primaryModel !== 'gemini-3.1-flash-lite') {
      response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: JSON.stringify(userPayload),
          config: schemaConfig,
        })
      );
    } else {
      throw err;
    }
  }

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as AIUnderstandingResult;

  // Deterministic server-side safety guard: recalculate line totals & enforce missing-field checks
  if (parsed.proposedTransaction) {
    const pt = parsed.proposedTransaction;
    pt.date = pt.date && /^\d{4}-\d{2}-\d{2}$/.test(pt.date) ? pt.date : todayIsoDate();
    pt.items = Array.isArray(pt.items) ? pt.items : [];
    for (const item of pt.items) {
      item.quantity = Number(item.quantity) || 0;
      item.unitPrice = Number(item.unitPrice) || 0;
      item.lineTotal = Math.round((item.quantity * item.unitPrice + Number.EPSILON) * 100) / 100;
    }
    const itemsSum = pt.items.reduce((s, it) => s + it.lineTotal, 0);
    if (pt.items.length > 0 && itemsSum > 0) {
      pt.totalAmount = Math.round((itemsSum + Number.EPSILON) * 100) / 100;
    } else {
      pt.totalAmount = Number(pt.totalAmount) || 0;
    }
    if (pt.totalAmount <= 0 && ['record_sale', 'record_udhar_sale', 'record_repayment', 'record_expense'].includes(parsed.intent)) {
      parsed.needsConfirmation = false;
      parsed.intent = 'clarify';
      if (!parsed.missingFields.includes('amount')) {
        parsed.missingFields.push('amount');
      }
      if (!parsed.clarificationQuestion) {
        parsed.clarificationQuestion = parsed.assistantReply;
      }
    }
  }

  return parsed;
}

export async function synthesizeSpeechWithGemini(
  text: string,
  language: LanguageCode
): Promise<{ audioBase64: string; mimeType: string }> {
  const ai = getAIClient();
  const styleHint =
    language === 'te'
      ? 'Warm, clear Indian shop assistant speaking Telugu naturally'
      : language === 'hi'
      ? 'Warm, clear Indian shop assistant speaking Hindi naturally'
      : 'Warm, clear Indian retail assistant speaking English clearly';

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: styleHint,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    })
  );

  const part = response.candidates?.[0]?.content?.parts?.[0];
  const base64Audio = part?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Speech synthesis did not return audio data.');
  }
  return {
    audioBase64: base64Audio,
    mimeType: part?.inlineData?.mimeType || 'audio/wav',
  };
}

export async function generateBusinessInsightsWithGemini(params: {
  language: LanguageCode;
  shop: ShopProfile;
  dashboard: DashboardSummary;
  products: Product[];
  customers: Customer[];
  monthlyReport: ReportSummary;
}): Promise<BusinessInsightResult> {
  const ai = getAIClient();
  const { language, shop, dashboard, products, customers, monthlyReport } = params;

  const lowStock = products
    .filter((p) => p.stockQty <= p.lowStockThreshold)
    .map((p) => ({ name: p.name, stock: `${p.stockQty} ${p.unit}`, threshold: p.lowStockThreshold }));

  const udharTop = customers
    .filter((c) => c.udharBalance > 0)
    .sort((a, b) => b.udharBalance - a.udharBalance)
    .slice(0, 5)
    .map((c) => ({ name: c.name, phone: c.phone, balance: c.udharBalance }));

  const insightsModel = shop.aiSettings?.modelName || 'gemini-4-hydrogen';
  const insightsContents = JSON.stringify({
    shopName: shop.name,
    shopType: shop.shopType,
    language: LANGUAGE_LABELS[language],
    dashboard,
    monthlyReport,
    lowStockProducts: lowStock,
    topUdharCustomers: udharTop,
  });
  const insightsConfig = {
    systemInstruction: `You are DukaanSaathi Business Advisor. Analyze the real store numbers and generate practical, grounded retail insights, restock order recommendations, and polite payment reminder messages in ${LANGUAGE_LABELS[language]}. Keep numbers accurate to the provided JSON. Write all text fields (headline, highlights, reason, suggestedMessage, salesTrendNote) in ${LANGUAGE_LABELS[language]}.`,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING },
        highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        restockSuggestions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              productName: { type: Type.STRING },
              currentStock: { type: Type.STRING },
              suggestedOrder: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
          },
        },
        udharFollowups: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              customerName: { type: Type.STRING },
              balance: { type: Type.NUMBER },
              suggestedMessage: { type: Type.STRING },
            },
          },
        },
        salesTrendNote: { type: Type.STRING },
      },
      required: [
        'headline',
        'highlights',
        'restockSuggestions',
        'udharFollowups',
        'salesTrendNote',
      ],
    },
  };

  let response;
  try {
    response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: insightsModel,
        contents: insightsContents,
        config: {
          ...insightsConfig,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );
  } catch (err) {
    if (isTransientError(err) && insightsModel !== 'gemini-3.1-flash-lite') {
      response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: insightsContents,
          config: insightsConfig,
        })
      );
    } else {
      throw err;
    }
  }

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw) as BusinessInsightResult;
}
