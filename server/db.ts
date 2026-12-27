import fs from 'fs';
import path from 'path';
import type {
  ActivityLog,
  AutomationRun,
  AutomationWorkflow,
  CalendarItem,
  CompetitorEntry,
  EducationResource,
  InvestigationResult,
  KnowledgeChunk,
  KnowledgeDocument,
  MarketingAsset,
  MerchantProblem,
  ProductFeature,
  SolutionMapping,
  TransactionRecord,
} from '../src/types';
import {
  seedActivity,
  seedAutomationRuns,
  seedCalendar,
  seedCompetitors,
  seedEducation,
  seedInvestigations,
  seedKnowledgeDocs,
  seedMarketingAssets,
  seedProblems,
  seedProducts,
  seedSolutions,
  seedTransactions,
  seedWorkflows,
} from './seed';
import { getSupabaseConfigStatus, syncDatabaseToSupabase } from './supabase';

export interface StoredDatabase {
  workspaceName: string;
  aiProvider: 'gemini' | 'openai-fallback';
  demoMode: boolean;
  sandboxConnected: boolean;
  problems: MerchantProblem[];
  investigations: InvestigationResult[];
  transactions: TransactionRecord[];
  products: ProductFeature[];
  knowledgeDocuments: KnowledgeDocument[];
  knowledgeChunks: KnowledgeChunk[];
  solutionMappings: SolutionMapping[];
  educationResources: EducationResource[];
  marketingAssets: MarketingAsset[];
  competitors: CompetitorEntry[];
  contentCalendar: CalendarItem[];
  automationWorkflows: AutomationWorkflow[];
  automationRuns: AutomationRun[];
  activityLogs: ActivityLog[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'can', 'will', 'your', 'our', 'their',
  'when', 'where', 'what', 'which', 'while', 'about', 'into', 'over', 'some',
  'more', 'only', 'also', 'than', 'then', 'they', 'them', 'been', 'being',
  'must', 'should', 'could', 'would', 'may', 'might', 'via', 'per', 'all',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_/\- ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

export function chunkDocument(doc: KnowledgeDocument): KnowledgeChunk[] {
  const clean = doc.extractedContent.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const maxLen = 420;
  const sentences = clean.split(/(?<=[.!?])\s+/);
  const chunks: KnowledgeChunk[] = [];
  let buf = '';
  let idx = 0;

  for (const s of sentences) {
    if ((buf + ' ' + s).trim().length > maxLen && buf.length > 0) {
      chunks.push({
        id: `${doc.id}-chunk-${idx}`,
        documentId: doc.id,
        index: idx,
        text: buf.trim(),
        keywords: Array.from(new Set(tokenize(`${doc.title} ${doc.productCategory} ${buf}`))),
      });
      idx += 1;
      buf = s;
    } else {
      buf = (buf + ' ' + s).trim();
    }
  }
  if (buf.trim().length > 0) {
    chunks.push({
      id: `${doc.id}-chunk-${idx}`,
      documentId: doc.id,
      index: idx,
      text: buf.trim(),
      keywords: Array.from(new Set(tokenize(`${doc.title} ${doc.productCategory} ${buf}`))),
    });
  }
  return chunks;
}

function buildInitialDb(): StoredDatabase {
  const chunks: KnowledgeChunk[] = [];
  const docs = seedKnowledgeDocs.map((d) => {
    const dc = chunkDocument(d);
    chunks.push(...dc);
    return { ...d, chunkCount: dc.length };
  });

  return {
    workspaceName: 'Cashfree Merchant Intelligence Hub',
    aiProvider: 'gemini',
    demoMode: true,
    sandboxConnected: false,
    problems: seedProblems,
    investigations: seedInvestigations,
    transactions: seedTransactions,
    products: seedProducts,
    knowledgeDocuments: docs,
    knowledgeChunks: chunks,
    solutionMappings: seedSolutions,
    educationResources: seedEducation,
    marketingAssets: seedMarketingAssets,
    competitors: seedCompetitors,
    contentCalendar: seedCalendar,
    automationWorkflows: seedWorkflows,
    automationRuns: seedAutomationRuns,
    activityLogs: seedActivity,
  };
}

let cachedDb: StoredDatabase | null = null;

export function getDb(): StoredDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      cachedDb = JSON.parse(raw) as StoredDatabase;
      return cachedDb;
    }
  } catch (err) {
    console.warn('Could not read persisted DB, re-seeding:', err);
  }
  cachedDb = buildInitialDb();
  saveDb(cachedDb);
  return cachedDb;
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncInFlight = false;
let syncPending = false;

function scheduleSupabaseSync(db: StoredDatabase): void {
  if (!getSupabaseConfigStatus().configured) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    if (syncInFlight) {
      syncPending = true;
      return;
    }
    syncInFlight = true;
    try {
      const result = await syncDatabaseToSupabase(db);
      if (!result.ok) {
        console.warn('Background Supabase sync warning:', result.error);
      }
    } catch (err) {
      console.warn('Background Supabase sync failed:', err);
    } finally {
      syncInFlight = false;
      if (syncPending) {
        syncPending = false;
        scheduleSupabaseSync(cachedDb || db);
      }
    }
  }, 600);
}

export function saveDb(db: StoredDatabase): void {
  cachedDb = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    console.error('Failed to persist DB:', err);
  }
  scheduleSupabaseSync(db);
}

export function resetDbToSeed(): StoredDatabase {
  const fresh = buildInitialDb();
  saveDb(fresh);
  return fresh;
}

export function addActivity(
  db: StoredDatabase,
  type: ActivityLog['type'],
  message: string,
  actor = 'Workspace User',
  isDemoData = false
): void {
  db.activityLogs.unshift({
    id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type,
    message,
    actor,
    timestamp: new Date().toISOString(),
    isDemoData,
  });
  if (db.activityLogs.length > 60) {
    db.activityLogs = db.activityLogs.slice(0, 60);
  }
}

export function reindexKnowledge(db: StoredDatabase): void {
  const allChunks: KnowledgeChunk[] = [];
  db.knowledgeDocuments = db.knowledgeDocuments.map((doc) => {
    const dc = chunkDocument(doc);
    allChunks.push(...dc);
    return {
      ...doc,
      chunkCount: dc.length,
      lastIndexedDate: new Date().toISOString().slice(0, 10),
    };
  });
  db.knowledgeChunks = allChunks;
}

export interface RetrievedPassage {
  document: KnowledgeDocument;
  excerpt: string;
  score: number;
}

export function retrieveRelevantKnowledge(
  db: StoredDatabase,
  query: string,
  topK = 5
): RetrievedPassage[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return db.knowledgeDocuments.slice(0, topK).map((doc) => ({
      document: doc,
      excerpt: doc.extractedContent.slice(0, 260),
      score: 0.1,
    }));
  }

  const docMap = new Map(db.knowledgeDocuments.map((d) => [d.id, d]));
  const docBest = new Map<string, RetrievedPassage>();

  for (const chunk of db.knowledgeChunks) {
    const doc = docMap.get(chunk.documentId);
    if (!doc) continue;

    const kwSet = new Set(chunk.keywords);
    const textLower = chunk.text.toLowerCase();
    let score = 0;

    for (const qt of queryTokens) {
      if (kwSet.has(qt)) score += 1.5;
      if (textLower.includes(qt)) score += 1.0;
      if (doc.title.toLowerCase().includes(qt)) score += 1.2;
      if (doc.productCategory.toLowerCase().includes(qt)) score += 0.6;
    }

    // Domain-specific slight boost for exact official docs
    if (doc.verificationStatus === 'Verified from official documentation' && score > 0) {
      score += 0.4;
    }

    if (score > 0) {
      const existing = docBest.get(doc.id);
      if (!existing || score > existing.score) {
        docBest.set(doc.id, { document: doc, excerpt: chunk.text, score });
      }
    }
  }

  return Array.from(docBest.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
