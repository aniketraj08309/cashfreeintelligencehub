import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { generateStructuredJson, isGeminiConfigured } from './server/ai';
import {
  addActivity,
  chunkDocument,
  getDb,
  reindexKnowledge,
  resetDbToSeed,
  retrieveRelevantKnowledge,
  saveDb,
} from './server/db';
import {
  getSupabaseConfigStatus,
  syncDatabaseToSupabase,
  testSupabaseConnection,
} from './server/supabase';
import {
  createSandboxOrder,
  getCashfreeSandboxStatus,
  getSandboxOrderDetails,
  verifyCashfreeWebhookSignature,
} from './server/cashfree';
import type {
  AutomationWorkflow,
  CheckoutInsightReport,
  EducationResource,
  InvestigationResult,
  KnowledgeDocument,
  MarketingAsset,
  MerchantProblem,
  ProblemCategory,
  ProblemSeverity,
  ProblemStatus,
  TransactionRecord,
  VerificationStatus,
} from './src/types';

const app = express();
app.use(
  express.json({
    limit: '5mb',
    verify: (req: Request & { rawBody?: string }, _res, buf) => {
      if (req.originalUrl?.startsWith('/api/webhooks/cashfree')) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Unexpected server error';
}

function getCronSecret(): string {
  return (process.env.AUTOMATION_CRON_SECRET || '').trim();
}

function isValidBearerSecret(authHeader: string | undefined, expected: string): boolean {
  if (!authHeader || !expected) return false;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const provided = match[1].trim();
  if (!provided) return false;
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function getEnvFlags() {
  return {
    geminiConfigured: isGeminiConfigured(),
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'MY_OPENAI_API_KEY'),
    supabaseConfigured: getSupabaseConfigStatus().configured,
    resendConfigured: Boolean(process.env.RESEND_API_KEY),
    posthogConfigured: Boolean(process.env.POSTHOG_API_KEY),
    githubActionsConfigured: getCronSecret().length >= 16,
  };
}

function getPublicState() {
  const db = getDb();
  const flags = getEnvFlags();
  const workflows = db.automationWorkflows.map((wf) => ({
    id: wf.id,
    name: wf.name,
    description: wf.description,
    lastStatus: wf.lastStatus,
    lastRunAt: wf.lastRunAt,
    steps: wf.steps,
  }));

  return {
    workspaceName: db.workspaceName,
    aiProvider: db.aiProvider,
    demoMode: db.demoMode,
    sandboxConnected: getCashfreeSandboxStatus().configured,
    ...flags,
    problems: db.problems,
    investigations: db.investigations,
    transactions: db.transactions,
    products: db.products,
    knowledgeDocuments: db.knowledgeDocuments,
    solutionMappings: db.solutionMappings,
    educationResources: db.educationResources,
    marketingAssets: db.marketingAssets,
    competitors: db.competitors,
    contentCalendar: db.contentCalendar,
    automationWorkflows: workflows,
    automationRuns: db.automationRuns,
    activityLogs: db.activityLogs,
  };
}

app.get('/api/state', (_req: Request, res: Response) => {
  res.json(getPublicState());
});

app.get('/api/supabase-schema', (_req: Request, res: Response) => {
  try {
    const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
    const sql = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf-8') : '-- schema.sql not found';
    res.type('text/plain').send(sql);
  } catch (err) {
    res.status(500).json({ error: formatError(err) });
  }
});

app.get('/api/supabase/status', async (_req: Request, res: Response) => {
  const status = await testSupabaseConnection();
  res.json(status);
});

app.post('/api/supabase/sync', async (_req: Request, res: Response) => {
  const db = getDb();
  const result = await syncDatabaseToSupabase(db);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  addActivity(db, 'document', 'Synced workspace records and demo seed data to Supabase PostgreSQL.', 'Supabase Sync', false);
  saveDb(db);
  res.json(result);
});

// ---- Cashfree Sandbox API (Test credentials only) ----
app.get('/api/cashfree/status', (_req: Request, res: Response) => {
  res.json(getCashfreeSandboxStatus());
});

app.post('/api/cashfree/orders', async (req: Request, res: Response) => {
  const schema = z.object({
    orderAmount: z.number().positive().max(100000).default(1499),
    orderNote: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sandbox order amount.' });
    return;
  }
  try {
    const order = await createSandboxOrder({
      orderAmount: parsed.data.orderAmount,
      orderNote: parsed.data.orderNote,
    });
    const db = getDb();
    addActivity(
      db,
      'problem',
      `Created Cashfree Sandbox test order ${String(order.order_id || '')} (₹${parsed.data.orderAmount}).`,
      'Cashfree Sandbox',
      false
    );
    saveDb(db);
    res.status(201).json(order);
  } catch (err) {
    res.status(400).json({ error: formatError(err) });
  }
});

app.get('/api/cashfree/orders/:orderId', async (req: Request, res: Response) => {
  const orderId = req.params.orderId?.trim();
  if (!orderId) {
    res.status(400).json({ error: 'Order ID is required.' });
    return;
  }
  try {
    const details = await getSandboxOrderDetails(orderId);
    res.json(details);
  } catch (err) {
    res.status(400).json({ error: formatError(err) });
  }
});

app.post('/api/webhooks/cashfree', (req: Request & { rawBody?: string }, res: Response) => {
  const timestamp = String(req.headers['x-webhook-timestamp'] || '');
  const signature = String(req.headers['x-webhook-signature'] || '');
  const rawBody = req.rawBody || '';

  const valid = verifyCashfreeWebhookSignature(rawBody, timestamp, signature);
  if (!valid) {
    res.status(401).json({ ok: false, error: 'Invalid HMAC-SHA256 webhook signature.' });
    return;
  }
  const eventType = String((req.body as { type?: string })?.type || 'UNKNOWN_EVENT');
  const orderId = String((req.body as { data?: { order?: { order_id?: string } } })?.data?.order?.order_id || '');
  const db = getDb();
  addActivity(
    db,
    'investigation',
    `Verified Cashfree Sandbox webhook: ${eventType}${orderId ? ` for ${orderId}` : ''}.`,
    'Webhook Listener',
    false
  );
  saveDb(db);
  res.status(200).json({ ok: true, verified: true, eventType });
});

// ---- Problems ----
const createProblemSchema = z.object({
  title: z.string().min(4).max(240),
  merchantName: z.string().min(2).max(120).optional().default('Demo Merchant'),
  merchantSegment: z.enum([
    'D2C and ecommerce',
    'Fashion and lifestyle',
    'Food and beverage',
    'Education',
    'SaaS',
    'Travel',
    'Subscription businesses',
    'Other',
  ]),
  industry: z.string().min(2).max(120),
  category: z.enum([
    'Payment failures',
    'Checkout abandonment',
    'Payment status issues',
    'Webhook issues',
    'Integration issues',
    'Payment performance',
    'Feature discovery',
    'Product understanding',
  ]),
  severity: z.enum(['High', 'Medium', 'Low']).optional().default('Medium'),
  description: z.string().min(10).max(4000),
  paymentMethod: z.string().max(80).optional(),
  transactionStatus: z.string().max(80).optional(),
  frequency: z.string().max(120).optional(),
  supportingInfo: z.string().max(3000).optional(),
});

app.post('/api/problems', (req: Request, res: Response) => {
  const parsed = createProblemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid problem submission', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const now = new Date().toISOString();
  const item: MerchantProblem = {
    id: `prob-${Date.now()}`,
    ...parsed.data,
    status: 'New',
    recommendedNextAction: 'Run AI investigation to retrieve supporting Cashfree documentation.',
    internalNotes: [],
    isDemoData: true,
    createdAt: now,
    updatedAt: now,
  };
  db.problems.unshift(item);
  addActivity(db, 'problem', `Recorded merchant problem: "${item.title}"`, 'Workspace User', false);
  saveDb(db);
  res.status(201).json(item);
});

const patchProblemSchema = z.object({
  title: z.string().min(4).max(240).optional(),
  description: z.string().min(5).max(4000).optional(),
  status: z
    .enum(['New', 'Investigating', 'Solution identified', 'Awaiting merchant information', 'Resolved'])
    .optional(),
  severity: z.enum(['High', 'Medium', 'Low']).optional(),
  recommendedNextAction: z.string().max(400).optional(),
});

app.patch('/api/problems/:id', (req: Request, res: Response) => {
  const parsed = patchProblemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload' });
    return;
  }
  const db = getDb();
  const idx = db.problems.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Problem not found' });
    return;
  }
  const updated: MerchantProblem = {
    ...db.problems[idx],
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  db.problems[idx] = updated;
  if (parsed.data.status) {
    addActivity(db, 'problem', `Updated status of "${updated.title}" to ${parsed.data.status}.`);
  }
  saveDb(db);
  res.json(updated);
});

app.post('/api/problems/:id/notes', (req: Request, res: Response) => {
  const schema = z.object({ text: z.string().min(2).max(1000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Note text is required' });
    return;
  }
  const db = getDb();
  const prob = db.problems.find((p) => p.id === req.params.id);
  if (!prob) {
    res.status(404).json({ error: 'Problem not found' });
    return;
  }
  const note = {
    id: `note-${Date.now()}`,
    text: parsed.data.text,
    createdAt: new Date().toISOString(),
    author: 'Workspace User',
  };
  prob.internalNotes.unshift(note);
  prob.updatedAt = note.createdAt;
  saveDb(db);
  res.status(201).json(prob);
});

app.delete('/api/problems/:id', (req: Request, res: Response) => {
  const db = getDb();
  const before = db.problems.length;
  db.problems = db.problems.filter((p) => p.id !== req.params.id);
  if (db.problems.length === before) {
    res.status(404).json({ error: 'Problem not found' });
    return;
  }
  db.investigations = db.investigations.filter((i) => i.problemId !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// ---- AI Investigation (Grounded RAG + Gemini Interactions API) ----
app.post('/api/problems/:id/investigate', async (req: Request, res: Response) => {
  const db = getDb();
  const prob = db.problems.find((p) => p.id === req.params.id);
  if (!prob) {
    res.status(404).json({ error: 'Problem not found' });
    return;
  }

  const query = `${prob.title} ${prob.category} ${prob.description} ${prob.paymentMethod ?? ''} ${prob.transactionStatus ?? ''} ${prob.supportingInfo ?? ''}`;
  const passages = retrieveRelevantKnowledge(db, query, 5);
  const catalogSummary = db.products
    .map(
      (p) =>
        `- ${p.productName} / ${p.featureName}: ${p.description} (Limits: ${p.limitations}; URL: ${p.documentationUrl}; Status: ${p.verificationStatus})`
    )
    .join('\n');

  const docsContext = passages
    .map(
      (p, idx) =>
        `[DOC ${idx + 1}] id=${p.document.id} | title="${p.document.title}" | url=${p.document.sourceUrl} | status="${p.document.verificationStatus}"\nExcerpt: ${p.excerpt}`
    )
    .join('\n\n');

  const systemInstruction = `You are the Cashfree Merchant Intelligence Engine assisting Product Marketing, Sales, Support, and CSM teams.
Rules (mandatory):
1. Ground EVERY Cashfree product capability and troubleshooting recommendation ONLY in the provided retrieved documentation and product catalog.
2. Never invent Cashfree features, pricing, SLAs, or internal system access.
3. Never treat a webhook issue or any single hypothesis as a confirmed root cause; frame possible causes as hypotheses requiring verification.
4. Distinguish clearly between Success, Pending, and Failure payment states. Never treat Pending as confirmed failure.
5. If no verified Cashfree capability solves the request, state that clearly in noVerifiedSolutionNote.
6. Keep merchantCommunication friendly, simple, accurate, and non-technical with zero exaggerated marketing claims.
7. Never recommend marking the problem resolved automatically.`;

  const prompt = `Investigate this merchant problem:
Title: ${prob.title}
Merchant: ${prob.merchantName} (${prob.merchantSegment} / ${prob.industry})
Selected Category: ${prob.category}
Payment Method: ${prob.paymentMethod || 'Not specified'}
Transaction Status: ${prob.transactionStatus || 'Not specified'}
Frequency: ${prob.frequency || 'Not specified'}
Description: ${prob.description}
Supporting Info: ${prob.supportingInfo || 'None provided'}

Retrieved Cashfree Knowledge Base Excerpts:
${docsContext || 'No matching documents retrieved.'}

Documented Product Features:
${catalogSummary}`;

  const schema = {
    type: 'object',
    properties: {
      classification: {
        type: 'string',
        enum: [
          'Payment failures',
          'Checkout abandonment',
          'Payment status issues',
          'Webhook issues',
          'Integration issues',
          'Payment performance',
          'Feature discovery',
          'Product understanding',
        ],
      },
      extractedDetails: { type: 'array', items: { type: 'string' } },
      problemSummary: { type: 'string' },
      possibleCauses: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            cause: { type: 'string' },
            likelihoodNote: { type: 'string' },
            requiresCheck: { type: 'string' },
          },
          required: ['cause', 'likelihoodNote', 'requiresCheck'],
        },
      },
      missingInformation: { type: 'array', items: { type: 'string' } },
      relevantCapabilities: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            productName: { type: 'string' },
            featureName: { type: 'string' },
            whyRelevant: { type: 'string' },
            docUrl: { type: 'string' },
            limitations: { type: 'string' },
          },
          required: ['productName', 'featureName', 'whyRelevant', 'docUrl', 'limitations'],
        },
      },
      noVerifiedSolutionNote: { type: 'string' },
      recommendedNextSteps: { type: 'array', items: { type: 'string' } },
      merchantCommunication: { type: 'string' },
      internalTeamNotes: { type: 'array', items: { type: 'string' } },
      troubleshootingChecklist: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            item: { type: 'string' },
            owner: { type: 'string', enum: ['Merchant Tech', 'Cashfree Support', 'CSM / PMM'] },
          },
          required: ['item', 'owner'],
        },
      },
    },
    required: [
      'classification',
      'extractedDetails',
      'problemSummary',
      'possibleCauses',
      'missingInformation',
      'relevantCapabilities',
      'recommendedNextSteps',
      'merchantCommunication',
      'internalTeamNotes',
      'troubleshootingChecklist',
    ],
  };

  try {
    const aiData = await generateStructuredJson<{
      classification: ProblemCategory;
      extractedDetails: string[];
      problemSummary: string;
      possibleCauses: Array<{ cause: string; likelihoodNote: string; requiresCheck: string }>;
      missingInformation: string[];
      relevantCapabilities: InvestigationResult['relevantCapabilities'];
      noVerifiedSolutionNote?: string;
      recommendedNextSteps: string[];
      merchantCommunication: string;
      internalTeamNotes: string[];
      troubleshootingChecklist: Array<{ item: string; owner: 'Merchant Tech' | 'Cashfree Support' | 'CSM / PMM' }>;
    }>(systemInstruction, prompt, schema);

    const inv: InvestigationResult = {
      id: `inv-${Date.now()}`,
      problemId: prob.id,
      createdAt: new Date().toISOString(),
      provider: 'Gemini API (gemini-helium) · RAG Grounded',
      classification: aiData.classification,
      extractedDetails: aiData.extractedDetails,
      problemSummary: aiData.problemSummary,
      possibleCauses: aiData.possibleCauses,
      missingInformation: aiData.missingInformation,
      evidence: passages.map((p) => ({
        documentId: p.document.id,
        title: p.document.title,
        sourceUrl: p.document.sourceUrl,
        excerpt: p.excerpt,
        verificationStatus: p.document.verificationStatus,
      })),
      relevantCapabilities: aiData.relevantCapabilities,
      noVerifiedSolutionNote: aiData.noVerifiedSolutionNote || undefined,
      recommendedNextSteps: aiData.recommendedNextSteps,
      merchantCommunication: aiData.merchantCommunication,
      internalTeamNotes: aiData.internalTeamNotes,
      troubleshootingChecklist: aiData.troubleshootingChecklist.map((c) => ({ ...c, done: false })),
    };

    db.investigations.unshift(inv);
    prob.latestInvestigationId = inv.id;
    // Never automatically mark Resolved! Set to Investigating or Solution identified
    if (prob.status === 'New') {
      prob.status = inv.relevantCapabilities.length > 0 ? 'Solution identified' : 'Investigating';
    }
    prob.recommendedNextAction = inv.recommendedNextSteps[0] || prob.recommendedNextAction;
    prob.updatedAt = inv.createdAt;
    addActivity(
      db,
      'investigation',
      `Completed AI investigation for "${prob.title}" using ${inv.evidence.length} cited knowledge sources.`,
      'Gemini Engine',
      false
    );
    saveDb(db);
    res.json({ investigation: inv, problem: prob });
  } catch (err) {
    console.error('Investigation API error:', err);
    res.status(502).json({
      error: `AI investigation failed: ${formatError(err)}. Verify GEMINI_API_KEY in Settings > Secrets.`,
    });
  }
});

// ---- Toggle checklist item ----
app.patch('/api/investigations/:invId/checklist', (req: Request, res: Response) => {
  const schema = z.object({ index: z.number().int().min(0), done: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid checklist payload' });
    return;
  }
  const db = getDb();
  const inv = db.investigations.find((i) => i.id === req.params.invId);
  if (!inv || !inv.troubleshootingChecklist[parsed.data.index]) {
    res.status(404).json({ error: 'Checklist item not found' });
    return;
  }
  inv.troubleshootingChecklist[parsed.data.index].done = parsed.data.done;
  saveDb(db);
  res.json(inv);
});

// ---- Transactions CSV Import ----
const txnImportSchema = z.object({
  records: z
    .array(
      z.object({
        orderId: z.string().min(1).max(80),
        transactionId: z.string().min(1).max(80),
        timestamp: z.string().min(4).max(60),
        paymentMethod: z.enum(['UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Wallet', 'Pay Later']),
        amount: z.number().positive().max(10000000),
        status: z.enum(['Success', 'Pending', 'Failure']),
        failureReason: z.string().max(120).optional().default(''),
        merchantSegment: z
          .enum([
            'D2C and ecommerce',
            'Fashion and lifestyle',
            'Food and beverage',
            'Education',
            'SaaS',
            'Travel',
            'Subscription businesses',
            'Other',
          ])
          .optional()
          .default('D2C and ecommerce'),
      })
    )
    .min(1)
    .max(500),
  replaceSample: z.boolean().optional().default(false),
});

app.post('/api/transactions/import', (req: Request, res: Response) => {
  const parsed = txnImportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid transaction records', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const imported: TransactionRecord[] = parsed.data.records.map((r, i) => ({
    id: `txn-csv-${Date.now()}-${i}`,
    orderId: r.orderId,
    transactionId: r.transactionId,
    timestamp: Number.isNaN(Date.parse(r.timestamp)) ? new Date().toISOString() : new Date(r.timestamp).toISOString(),
    paymentMethod: r.paymentMethod,
    amount: r.amount,
    currency: 'INR',
    status: r.status,
    failureReason: r.status === 'Pending' && !r.failureReason ? 'AWAITING_BANK_CONFIRMATION' : r.failureReason,
    merchantSegment: r.merchantSegment,
    source: 'csv',
  }));

  if (parsed.data.replaceSample) {
    db.transactions = imported;
  } else {
    db.transactions = [...imported, ...db.transactions].slice(0, 1000);
  }
  addActivity(db, 'problem', `Imported ${imported.length} transaction records via CSV upload.`, 'Workspace User', false);
  saveDb(db);
  res.status(201).json({ count: imported.length, transactions: db.transactions });
});

// ---- Checkout AI Insights ----
app.post('/api/checkout/insights', async (req: Request, res: Response) => {
  const stats = req.body?.summary;
  if (!stats || typeof stats !== 'object') {
    res.status(400).json({ error: 'Checkout summary metrics are required.' });
    return;
  }
  const db = getDb();
  const capabilities = db.products
    .filter((p) => ['Hosted Checkout', 'Payment Gateway', 'Spark'].includes(p.productName))
    .map((p) => `${p.productName}: ${p.featureName} (${p.documentationUrl})`)
    .join('\n');

  const systemInstruction = `You are a Cashfree payments analytics advisor reviewing SYNTHETIC/DEMO transaction metrics.
Rules:
1. Always distinguish Success, Pending, and Failure. Never treat Pending as a confirmed failure.
2. Where status is uncertain, recommend verifying authoritative order status via GET /orders/{order_id}/payments and webhooks.
3. Recommend only documented Cashfree capabilities from the provided list.
4. Keep observations cautious and grounded in the numbers provided.`;

  const schema = {
    type: 'object',
    properties: {
      whatChanged: { type: 'string' },
      highestFailureMethods: { type: 'array', items: { type: 'string' } },
      topFailureReasons: { type: 'array', items: { type: 'string' } },
      unusualPatterns: { type: 'array', items: { type: 'string' } },
      merchantChecks: { type: 'array', items: { type: 'string' } },
      relevantCapabilities: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            reason: { type: 'string' },
            docUrl: { type: 'string' },
          },
          required: ['name', 'reason', 'docUrl'],
        },
      },
    },
    required: [
      'whatChanged',
      'highestFailureMethods',
      'topFailureReasons',
      'unusualPatterns',
      'merchantChecks',
      'relevantCapabilities',
    ],
  };

  try {
    const out = await generateStructuredJson<Omit<CheckoutInsightReport, 'generatedAt' | 'provider'>>(
      systemInstruction,
      `Filtered Checkout Analytics Summary (Sample/Demo Data):\n${JSON.stringify(stats, null, 2)}\n\nDocumented Cashfree Capabilities:\n${capabilities}`,
      schema
    );
    const report: CheckoutInsightReport = {
      ...out,
      generatedAt: new Date().toISOString(),
      provider: 'Gemini API (gemini-helium)',
    };
    addActivity(db, 'investigation', 'Generated Checkout Health AI insights report from filtered dataset.');
    saveDb(db);
    res.json(report);
  } catch (err) {
    res.status(502).json({ error: `Checkout insights failed: ${formatError(err)}` });
  }
});

// ---- Knowledge Base ----
const addDocSchema = z.object({
  title: z.string().min(3).max(200),
  sourceUrl: z.string().max(400).optional().default(''),
  productCategory: z.string().min(2).max(100),
  documentType: z.enum(['Official Doc', 'Product Page', 'Blog Article', 'PDF Upload', 'CSV Data', 'Manual Entry']),
  extractedContent: z.string().min(20).max(25000),
  verificationStatus: z.enum([
    'Verified from official documentation',
    'Needs verification',
    'Internal assumption',
    'Simulated example',
  ]),
  sourceVersion: z.string().max(60).optional().default('v1.0'),
});

app.post('/api/knowledge', (req: Request, res: Response) => {
  const parsed = addDocSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid knowledge document', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const doc: KnowledgeDocument = {
    id: `doc-${Date.now()}`,
    ...parsed.data,
    chunkCount: 0,
    lastIndexedDate: new Date().toISOString().slice(0, 10),
  };
  const chunks = chunkDocument(doc);
  doc.chunkCount = chunks.length;
  db.knowledgeDocuments.unshift(doc);
  db.knowledgeChunks.push(...chunks);
  addActivity(db, 'document', `Indexed document "${doc.title}" (${chunks.length} searchable chunks).`);
  saveDb(db);
  res.status(201).json(doc);
});

app.post('/api/knowledge/:id/reindex', (req: Request, res: Response) => {
  const db = getDb();
  const doc = db.knowledgeDocuments.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  reindexKnowledge(db);
  addActivity(db, 'document', `Re-indexed Knowledge Base (${db.knowledgeChunks.length} total chunks).`);
  saveDb(db);
  res.json({ ok: true, documents: db.knowledgeDocuments });
});

app.delete('/api/knowledge/:id', (req: Request, res: Response) => {
  const db = getDb();
  db.knowledgeDocuments = db.knowledgeDocuments.filter((d) => d.id !== req.params.id);
  db.knowledgeChunks = db.knowledgeChunks.filter((c) => c.documentId !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.get('/api/knowledge/search', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const db = getDb();
  const results = retrieveRelevantKnowledge(db, q, 6);
  res.json({ query: q, results });
});

// ---- Solution Mappings ----
app.post('/api/solutions', (req: Request, res: Response) => {
  const schema = z.object({
    problemId: z.string().optional(),
    problemSummary: z.string().min(5).max(300),
    problemCategory: z.enum([
      'Payment failures',
      'Checkout abandonment',
      'Payment status issues',
      'Webhook issues',
      'Integration issues',
      'Payment performance',
      'Feature discovery',
      'Product understanding',
    ]),
    productName: z.string().min(2).max(100),
    featureName: z.string().min(2).max(160),
    whyRelevant: z.string().min(5).max(800),
    supportingDocTitle: z.string().min(2).max(200),
    supportingDocUrl: z.string().max(400),
    prerequisites: z.array(z.string()).default([]),
    recommendedAction: z.string().min(5).max(800),
    doesNotAddress: z.string().min(3).max(800),
    hasVerifiedCapability: z.boolean().default(true),
    verificationStatus: z
      .enum(['Verified from official documentation', 'Needs verification', 'Internal assumption', 'Simulated example'])
      .default('Needs verification'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid solution mapping' });
    return;
  }
  const db = getDb();
  const mapping = {
    id: `sol-${Date.now()}`,
    ...parsed.data,
    createdAt: new Date().toISOString(),
    isDemoData: false,
  };
  db.solutionMappings.unshift(mapping);
  addActivity(db, 'solution', `Saved solution mapping: ${mapping.productName} — ${mapping.featureName}.`);
  saveDb(db);
  res.status(201).json(mapping);
});

app.delete('/api/solutions/:id', (req: Request, res: Response) => {
  const db = getDb();
  db.solutionMappings = db.solutionMappings.filter((s) => s.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// ---- Merchant Education Centre ----
const genEduSchema = z.object({
  productName: z.string().min(2).max(100),
  featureName: z.string().min(2).max(160),
  merchantIndustry: z.string().min(2).max(100),
  topic: z.string().min(3).max(200),
  contentType: z.enum([
    'Product explainer',
    'FAQ',
    'Integration guide',
    'Troubleshooting guide',
    'Merchant onboarding guide',
    'Feature announcement article',
    'Email explainer',
    'Short video script',
    'Step-by-step tutorial',
  ]),
});

app.post('/api/education/generate', async (req: Request, res: Response) => {
  const parsed = genEduSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid education generation request' });
    return;
  }
  const db = getDb();
  const passages = retrieveRelevantKnowledge(db, `${parsed.data.productName} ${parsed.data.featureName} ${parsed.data.topic}`, 4);
  const context = passages
    .map((p) => `- ${p.document.title} (${p.document.sourceUrl}): ${p.excerpt}`)
    .join('\n');

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      body: { type: 'string' },
      factualReviewNotes: { type: 'array', items: { type: 'string' } },
    },
    required: ['title', 'body', 'factualReviewNotes'],
  };

  try {
    const out = await generateStructuredJson<{
      title: string;
      body: string;
      factualReviewNotes: string[];
    }>(
      'Write clear, accurate, jargon-light merchant education grounded strictly in provided Cashfree documentation. Avoid exaggerated marketing claims or invented metrics. Output markdown headings inside body.',
      `Create a "${parsed.data.contentType}" for a "${parsed.data.merchantIndustry}" merchant.\nProduct: ${parsed.data.productName}\nFeature: ${parsed.data.featureName}\nTopic: ${parsed.data.topic}\n\nRetrieved Sources:\n${context}`,
      schema
    );
    const resource: EducationResource = {
      id: `edu-${Date.now()}`,
      title: out.title,
      productName: parsed.data.productName,
      featureName: parsed.data.featureName,
      merchantIndustry: parsed.data.merchantIndustry,
      contentType: parsed.data.contentType,
      body: out.body,
      sourceCitations: passages.map((p) => ({ title: p.document.title, url: p.document.sourceUrl })),
      factualReviewNotes: out.factualReviewNotes,
      status: 'Draft',
      createdAt: new Date().toISOString(),
      isDemoData: false,
    };
    db.educationResources.unshift(resource);
    addActivity(db, 'education', `Generated ${resource.contentType}: "${resource.title}".`, 'Gemini Engine');
    saveDb(db);
    res.status(201).json(resource);
  } catch (err) {
    res.status(502).json({ error: `Education generation failed: ${formatError(err)}` });
  }
});

app.patch('/api/education/:id', (req: Request, res: Response) => {
  const schema = z.object({
    title: z.string().min(3).max(200).optional(),
    body: z.string().min(5).max(12000).optional(),
    status: z.enum(['Draft', 'In Review', 'Approved']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update' });
    return;
  }
  const db = getDb();
  const item = db.educationResources.find((e) => e.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Resource not found' });
    return;
  }
  Object.assign(item, parsed.data);
  saveDb(db);
  res.json(item);
});

app.delete('/api/education/:id', (req: Request, res: Response) => {
  const db = getDb();
  db.educationResources = db.educationResources.filter((e) => e.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// ---- Product Marketing Workspace ----
const genMktSchema = z.object({
  campaignTitle: z.string().min(3).max(160),
  productName: z.string().min(2).max(100),
  targetAudience: z.string().min(2).max(140),
  assetType: z.enum([
    'Positioning statement',
    'WhatsApp message',
    'Email campaign',
    'LinkedIn post',
    'Blog outline',
    'Landing-page copy',
    'Demo script',
    'Feature announcement',
    'Sales battlecard',
    'Objection-handling guide',
    'Product pitch',
    'Conversation guide',
  ]),
  brief: z.string().min(5).max(1500),
});

app.post('/api/marketing/generate', async (req: Request, res: Response) => {
  const parsed = genMktSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid marketing asset request' });
    return;
  }
  const db = getDb();
  const passages = retrieveRelevantKnowledge(db, `${parsed.data.productName} ${parsed.data.brief}`, 4);
  const context = passages.map((p) => `- ${p.document.title} (${p.document.sourceUrl}): ${p.excerpt}`).join('\n');

  const schema = {
    type: 'object',
    properties: { content: { type: 'string' } },
    required: ['content'],
  };

  try {
    const out = await generateStructuredJson<{ content: string }>(
      'You are a B2B Fintech Product Marketing Manager creating grounded Cashfree product marketing and sales enablement drafts. Use ONLY verified capabilities from the retrieved docs. Do NOT invent metrics, competitor pricing, or unsupported claims.',
      `Campaign: ${parsed.data.campaignTitle}\nAsset Type: ${parsed.data.assetType}\nProduct: ${parsed.data.productName}\nTarget Audience: ${parsed.data.targetAudience}\nBrief: ${parsed.data.brief}\n\nRetrieved Cashfree Sources:\n${context}`,
      schema
    );
    const asset: MarketingAsset = {
      id: `mkt-${Date.now()}`,
      campaignTitle: parsed.data.campaignTitle,
      assetType: parsed.data.assetType,
      productName: parsed.data.productName,
      targetAudience: parsed.data.targetAudience,
      content: out.content,
      status: 'Needs Approval',
      sourceRefs: Array.from(new Set(passages.map((p) => p.document.sourceUrl).filter(Boolean))),
      createdAt: new Date().toISOString(),
      isDemoData: false,
    };
    db.marketingAssets.unshift(asset);
    addActivity(db, 'marketing', `Created ${asset.assetType} for "${asset.campaignTitle}" (Needs Approval).`, 'Gemini Engine');
    saveDb(db);
    res.status(201).json(asset);
  } catch (err) {
    res.status(502).json({ error: `Marketing generation failed: ${formatError(err)}` });
  }
});

app.patch('/api/marketing/:id', (req: Request, res: Response) => {
  const schema = z.object({
    content: z.string().min(5).max(12000).optional(),
    status: z.enum(['Draft', 'Needs Approval', 'Approved']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid marketing update' });
    return;
  }
  const db = getDb();
  const asset = db.marketingAssets.find((m) => m.id === req.params.id);
  if (!asset) {
    res.status(404).json({ error: 'Asset not found' });
    return;
  }
  Object.assign(asset, parsed.data);
  saveDb(db);
  res.json(asset);
});

app.delete('/api/marketing/:id', (req: Request, res: Response) => {
  const db = getDb();
  db.marketingAssets = db.marketingAssets.filter((m) => m.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// ---- Competitors ----
app.post('/api/competitors', (req: Request, res: Response) => {
  const schema = z.object({
    name: z.string().min(2).max(100),
    category: z.string().min(2).max(100),
    verifiedCapabilities: z.string().min(3).max(1500),
    documentedGaps: z.string().max(1000).optional().default('Needs verification'),
    pricingNotes: z.string().max(500).optional().default('Not entered'),
    sourceUrl: z.string().max(400).optional().default(''),
    verificationStatus: z
      .enum(['Verified from official documentation', 'Needs verification', 'Internal assumption', 'Simulated example'])
      .default('Needs verification'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid competitor entry' });
    return;
  }
  const db = getDb();
  const entry = { id: `comp-${Date.now()}`, ...parsed.data, updatedAt: new Date().toISOString() };
  db.competitors.unshift(entry);
  saveDb(db);
  res.status(201).json(entry);
});

app.delete('/api/competitors/:id', (req: Request, res: Response) => {
  const db = getDb();
  db.competitors = db.competitors.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// ---- Content Calendar ----
app.post('/api/calendar', (req: Request, res: Response) => {
  const schema = z.object({
    campaign: z.string().min(2).max(160),
    contentType: z.string().min(2).max(80),
    targetMerchant: z.string().min(2).max(100),
    owner: z.string().min(2).max(80),
    publishDate: z.string().min(4).max(30),
    status: z.enum(['Planned', 'Drafting', 'In Review', 'Scheduled', 'Published']).default('Planned'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid calendar item' });
    return;
  }
  const db = getDb();
  const item = { id: `cal-${Date.now()}`, ...parsed.data, approved: false };
  db.contentCalendar.unshift(item);
  saveDb(db);
  res.status(201).json(item);
});

app.patch('/api/calendar/:id', (req: Request, res: Response) => {
  const schema = z.object({
    status: z.enum(['Planned', 'Drafting', 'In Review', 'Scheduled', 'Published']).optional(),
    approved: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update' });
    return;
  }
  const db = getDb();
  const item = db.contentCalendar.find((c) => c.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Calendar item not found' });
    return;
  }
  Object.assign(item, parsed.data);
  saveDb(db);
  res.json(item);
});

app.delete('/api/calendar/:id', (req: Request, res: Response) => {
  const db = getDb();
  db.contentCalendar = db.contentCalendar.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// ---- Automation Centre (Built-in AI Workflows grounded in Knowledge Base) ----
async function executeBuiltinWorkflow(
  workflowId: AutomationWorkflow['id'],
  inputSummary: string,
  actor = 'Gemini Engine'
) {
  const db = getDb();
  const wf = db.automationWorkflows.find((w) => w.id === workflowId);
  if (!wf) {
    return { statusCode: 404, error: 'Workflow not found' as const };
  }
  if (!isGeminiConfigured()) {
    return {
      statusCode: 503,
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' as const,
    };
  }

  const startedAt = new Date().toISOString();
  const cleanSummary = inputSummary.slice(0, 300) || wf.name;
  const passages = retrieveRelevantKnowledge(db, cleanSummary, 4);
  const context = passages.map((p) => `- ${p.document.title}: ${p.excerpt}`).join('\n');

  const schema =
    workflowId === 'wf-product-gtm'
      ? {
          type: 'object',
          properties: {
            positioning: { type: 'string' },
            valueProposition: { type: 'string' },
            whatsapp: { type: 'string' },
            email: { type: 'string' },
            linkedin: { type: 'string' },
            blogOutline: { type: 'string' },
            videoScript: { type: 'string' },
          },
          required: ['positioning', 'valueProposition', 'whatsapp', 'email', 'linkedin', 'blogOutline', 'videoScript'],
        }
      : workflowId === 'wf-doc-enablement'
      ? {
          type: 'object',
          properties: {
            capabilitiesSummary: { type: 'string' },
            faqs: { type: 'string' },
            salesTalkingPoints: { type: 'string' },
            objectionHandling: { type: 'string' },
            internalUpdate: { type: 'string' },
          },
          required: ['capabilitiesSummary', 'faqs', 'salesTalkingPoints', 'objectionHandling', 'internalUpdate'],
        }
      : {
          type: 'object',
          properties: {
            launchChecklist: { type: 'string' },
            contentDeliverables: { type: 'string' },
            scheduleSummary: { type: 'string' },
            ownershipAndStatus: { type: 'string' },
            trackingFramework: { type: 'string' },
          },
          required: ['launchChecklist', 'contentDeliverables', 'scheduleSummary', 'ownershipAndStatus', 'trackingFramework'],
        };

  let outputPreview: Record<string, unknown>;
  try {
    outputPreview = await generateStructuredJson<Record<string, unknown>>(
      `Execute the "${wf.name}" workflow strictly using the retrieved Cashfree documentation. Do not invent features or metrics. Output clear, concise, approval-ready drafts.`,
      `Input brief: ${cleanSummary}\n\nRetrieved Cashfree Context:\n${context}`,
      schema
    );
  } catch (err) {
    return { statusCode: 502, error: `Workflow AI step failed: ${formatError(err)}` };
  }

  const run = {
    id: `run-${Date.now()}`,
    workflowId,
    workflowName: wf.name,
    mode: 'builtin' as const,
    status: 'Completed' as const,
    inputSummary: cleanSummary,
    outputPreview,
    requiresApproval: true,
    approved: false,
    startedAt,
    completedAt: new Date().toISOString(),
  };
  wf.lastStatus = 'Completed';
  wf.lastRunAt = run.completedAt;
  db.automationRuns.unshift(run);
  addActivity(db, 'automation', `Executed "${wf.name}" (Built-in AI Workflow, awaiting human approval).`, actor, false);
  saveDb(db);
  return { statusCode: 200, run };
}

app.get('/api/automations/github-workflow', (_req: Request, res: Response) => {
  try {
    const baseDir = path.resolve(process.cwd(), '.github', 'workflows');
    const filePath = path.resolve(baseDir, 'hub-scheduled-automation.yml');
    if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'GitHub Actions workflow file not found.' });
      return;
    }
    const yaml = fs.readFileSync(filePath, 'utf-8');
    res.type('text/yaml; charset=utf-8').send(yaml);
  } catch (err) {
    res.status(500).json({ error: formatError(err) });
  }
});

const githubTriggerSchema = z.object({
  action: z.enum(['reindex_knowledge', 'sync_supabase', 'run_workflow']),
  workflowId: z.enum(['wf-product-gtm', 'wf-doc-enablement', 'wf-launch-calendar']).optional(),
  inputSummary: z.string().max(300).optional(),
});

app.post('/api/automations/github-trigger', async (req: Request, res: Response) => {
  const secret = getCronSecret();
  if (secret.length < 16) {
    res.status(503).json({
      error: 'AUTOMATION_CRON_SECRET is not configured (minimum 16 characters) in Settings > Secrets.',
    });
    return;
  }
  if (!isValidBearerSecret(req.headers.authorization, secret)) {
    res.status(401).json({ error: 'Unauthorized: invalid or missing bearer token.' });
    return;
  }

  const parsed = githubTriggerSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid trigger payload', details: parsed.error.flatten() });
    return;
  }

  const { action, workflowId, inputSummary } = parsed.data;
  const db = getDb();

  if (action === 'reindex_knowledge') {
    reindexKnowledge(db);
    addActivity(
      db,
      'automation',
      `GitHub Actions re-indexed Knowledge Base (${db.knowledgeChunks.length} searchable chunks).`,
      'GitHub Actions',
      false
    );
    saveDb(db);
    res.json({
      ok: true,
      action,
      documents: db.knowledgeDocuments.length,
      chunks: db.knowledgeChunks.length,
    });
    return;
  }

  if (action === 'sync_supabase') {
    const result = await syncDatabaseToSupabase(db);
    if (!result.ok) {
      res.status(502).json({ ok: false, action, error: result.error || 'Supabase sync failed' });
      return;
    }
    addActivity(
      db,
      'automation',
      'GitHub Actions completed scheduled sync to Supabase PostgreSQL.',
      'GitHub Actions',
      false
    );
    saveDb(db);
    res.json({ ok: true, action, syncedCounts: result.syncedCounts });
    return;
  }

  if (!workflowId) {
    res.status(400).json({ error: 'workflowId is required when action is run_workflow.' });
    return;
  }

  const outcome = await executeBuiltinWorkflow(
    workflowId,
    inputSummary || 'Scheduled workflow run from GitHub Actions',
    'GitHub Actions'
  );
  if ('error' in outcome) {
    res.status(outcome.statusCode).json({ error: outcome.error });
    return;
  }
  res.json({ ok: true, action, runId: outcome.run.id, status: outcome.run.status, requiresApproval: true });
});

app.post('/api/automations/:workflowId/run', async (req: Request, res: Response) => {
  const workflowId = req.params.workflowId as AutomationWorkflow['id'];
  const inputSummary = String(req.body?.inputSummary || 'Manual workflow trigger').slice(0, 300);
  const outcome = await executeBuiltinWorkflow(workflowId, inputSummary, 'Gemini Engine');
  if ('error' in outcome) {
    res.status(outcome.statusCode).json({ error: outcome.error });
    return;
  }
  res.json(outcome.run);
});

app.patch('/api/automations/runs/:runId/approve', (req: Request, res: Response) => {
  const db = getDb();
  const run = db.automationRuns.find((r) => r.id === req.params.runId);
  if (!run) {
    res.status(404).json({ error: 'Run not found' });
    return;
  }
  run.approved = true;
  addActivity(db, 'automation', `Approved output for workflow run "${run.workflowName}".`, 'Workspace User', false);
  saveDb(db);
  res.json(run);
});

// ---- Reset Demo Workspace ----
app.post('/api/settings/reset', (_req: Request, res: Response) => {
  resetDbToSeed();
  res.json(getPublicState());
});

// ---- Vite / Static Frontend ----
const PORT = Number(process.env.PORT) || 3000;

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cashfree Merchant Intelligence Hub running on http://localhost:${PORT}`);
  });
}

start();
