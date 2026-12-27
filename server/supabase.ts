import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { StoredDatabase } from './db';

export interface SupabaseStatus {
  configured: boolean;
  hasUrl: boolean;
  hasAnonKey: boolean;
  hasServiceKey: boolean;
  connected?: boolean;
  schemaReady?: boolean;
  tableCounts?: Record<string, number>;
  message?: string;
}

export function idToUuid(input: string): string {
  // Preserve already-valid UUIDs
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input)) {
    return input;
  }
  const hash = crypto.createHash('sha256').update(`cashfree-hub:${input}`).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function cleanEnv(val?: string): string {
  if (!val) return '';
  return val.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
}

function normalizeUrlWarning(url: string): string | null {
  if (!url) return null;
  if (url.includes('supabase.com/dashboard/project/')) {
    const match = url.match(/project\/([a-z0-9]+)/i);
    const ref = match ? match[1] : 'YOUR_PROJECT_REF';
    return `SUPABASE_URL is set to the Supabase Dashboard link instead of the API URL. Change SUPABASE_URL in AI Studio Settings > Secrets to: https://${ref}.supabase.co`;
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(url) && !url.startsWith('https://')) {
    return `SUPABASE_URL looks unusual (${url}). Expected format: https://your-project-ref.supabase.co`;
  }
  return null;
}

export function getSupabaseConfigStatus(): SupabaseStatus {
  const url = cleanEnv(process.env.SUPABASE_URL);
  const anonKey = cleanEnv(process.env.SUPABASE_ANON_KEY);
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const hasUrl = url.startsWith('https://');
  const hasAnonKey = anonKey.length > 10;
  const hasServiceKey = serviceKey.length > 10;
  return {
    configured: hasUrl && hasServiceKey && !url.includes('supabase.com/dashboard'),
    hasUrl,
    hasAnonKey,
    hasServiceKey,
  };
}

let cachedClient: SupabaseClient | null = null;
let cachedKeySig = '';

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = cleanEnv(process.env.SUPABASE_URL);
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url.startsWith('https://') || serviceKey.length <= 10 || url.includes('supabase.com/dashboard')) {
    return null;
  }

  const sig = `${url}|${serviceKey.slice(-6)}`;

  if (!cachedClient || cachedKeySig !== sig) {
    cachedClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKeySig = sig;
  }
  return cachedClient;
}

export async function testSupabaseConnection(): Promise<SupabaseStatus> {
  const url = cleanEnv(process.env.SUPABASE_URL);
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const anonKey = cleanEnv(process.env.SUPABASE_ANON_KEY);
  const base = getSupabaseConfigStatus();

  const urlWarning = normalizeUrlWarning(url);
  if (urlWarning) {
    return {
      ...base,
      connected: false,
      schemaReady: false,
      message: urlWarning,
    };
  }

  if (!base.configured) {
    const missing: string[] = [];
    if (!base.hasUrl) missing.push('SUPABASE_URL');
    if (!base.hasServiceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    return {
      ...base,
      connected: false,
      schemaReady: false,
      message: `Missing server secret(s): ${missing.join(', ')}. Add them in AI Studio Settings > Secrets and restart.`,
    };
  }

  const client = getSupabaseAdmin();
  if (!client) {
    return { ...base, connected: false, schemaReady: false, message: 'Could not initialize Supabase client.' };
  }

  try {
    // First probe the PostgREST root/table with a non-HEAD GET so error bodies are preserved
    const probe = await client.from('merchant_problems').select('id').limit(1);
    if (probe.error) {
      const errObj = probe.error as { message?: string; details?: string; hint?: string; code?: string };
      const status = (probe as { status?: number }).status;
      const detail = [errObj.message, errObj.details, errObj.hint].filter(Boolean).join(' — ');
      const code = errObj.code || '';

      // Detect missing table / schema not yet applied
      if (
        code === '42P01' ||
        code === 'PGRST205' ||
        detail.toLowerCase().includes('does not exist') ||
        detail.toLowerCase().includes('could not find the table') ||
        detail.toLowerCase().includes('schema cache')
      ) {
        return {
          ...base,
          connected: true,
          schemaReady: false,
          message: 'Connected to Supabase, but tables are missing. Run supabase-schema.sql in Supabase SQL Editor.',
        };
      }

      // Detect invalid or swapped key (e.g., publishable/anon pasted into service role, or revoked secret)
      if (status === 401 || status === 403 || detail.toLowerCase().includes('invalid api key') || detail.toLowerCase().includes('jwt')) {
        return {
          ...base,
          connected: false,
          schemaReady: false,
          message: `Supabase rejected the API key (HTTP ${status || 401}${code ? `, ${code}` : ''}). Make sure SUPABASE_SERVICE_ROLE_KEY uses your active Secret key (not a revoked key or publishable key). ${detail}`.trim(),
        };
      }

      // Fallback diagnostic with exact HTTP status + raw body hint
      const keyTypeHint = serviceKey.startsWith('sb_publishable_')
        ? ' Note: SUPABASE_SERVICE_ROLE_KEY currently starts with "sb_publishable_" instead of "sb_secret_" or a legacy service_role JWT.'
        : serviceKey === anonKey
        ? ' Note: SUPABASE_SERVICE_ROLE_KEY appears identical to SUPABASE_ANON_KEY.'
        : '';

      // Try direct fetch to /rest/v1/ to distinguish auth/network vs schema issue
      let fallbackDiag = '';
      try {
        const directRes = await fetch(`${url}/rest/v1/merchant_problems?select=id&limit=1`, {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        });
        const bodyText = (await directRes.text()).slice(0, 260);
        fallbackDiag = `HTTP ${directRes.status}: ${bodyText || directRes.statusText}`;
      } catch (fe) {
        fallbackDiag = fe instanceof Error ? fe.message : String(fe);
      }

      return {
        ...base,
        connected: false,
        schemaReady: false,
        message: `Supabase error checking merchant_problems: ${detail || fallbackDiag || `status ${status || 'unknown'}`}${code ? ` (${code})` : ''}.${keyTypeHint}`,
      };
    }

    // Table exists — gather counts cleanly
    const tables = [
      'merchant_problems',
      'transactions',
      'product_features',
      'knowledge_documents',
      'solution_mappings',
      'education_resources',
      'marketing_assets',
      'content_calendar',
    ];
    const counts: Record<string, number> = {};
    for (const table of tables) {
      const { count, error } = await client.from(table).select('id', { count: 'exact', head: true });
      counts[table] = error ? 0 : count ?? 0;
    }

    return {
      ...base,
      connected: true,
      schemaReady: true,
      tableCounts: counts,
      message: 'Connected to Supabase and verified all core tables.',
    };
  } catch (err) {
    return {
      ...base,
      connected: false,
      schemaReady: false,
      message: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}

export async function syncDatabaseToSupabase(db: StoredDatabase): Promise<{
  ok: boolean;
  syncedCounts: Record<string, number>;
  error?: string;
}> {
  const client = getSupabaseAdmin();
  if (!client) {
    return {
      ok: false,
      syncedCounts: {},
      error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured on the server.',
    };
  }

  try {
    const syncedCounts: Record<string, number> = {};

    // 1. Products (distinct)
    const productNames = Array.from(new Set(db.products.map((p) => p.productName)));
    const productRows = productNames.map((name) => ({
      name,
      category: name.includes('Spark') ? 'AI Operations' : name.includes('WebMCP') ? 'Agentic Commerce' : 'Payments',
      summary: `Publicly documented Cashfree ${name} capabilities.`,
      official_docs_url: 'https://www.cashfree.com/docs/',
    }));
    const { data: upsertedProducts, error: prodErr } = await client
      .from('products')
      .upsert(productRows, { onConflict: 'name' })
      .select('id, name');
    if (prodErr) throw prodErr;
    const prodIdByName = new Map((upsertedProducts || []).map((p) => [p.name, p.id]));
    syncedCounts.products = productRows.length;

    // 2. Product Features
    const featureRows = db.products.map((f) => ({
      id: idToUuid(f.id),
      product_id: prodIdByName.get(f.productName) || null,
      product_name: f.productName,
      feature_name: f.featureName,
      category: f.category,
      description: f.description,
      merchant_benefit: f.merchantBenefit,
      target_audience: f.targetAudience,
      relevant_problem: f.relevantProblem,
      supported_use_cases: f.supportedUseCases,
      limitations: f.limitations,
      documentation_url: f.documentationUrl,
      source_date: f.sourceDate,
      verification_status: f.verificationStatus,
    }));
    const { error: featErr } = await client.from('product_features').upsert(featureRows, { onConflict: 'id' });
    if (featErr) throw featErr;
    syncedCounts.product_features = featureRows.length;

    // 3. Merchant Problems
    const problemRows = db.problems.map((p) => ({
      id: idToUuid(p.id),
      title: p.title,
      merchant_name: p.merchantName,
      merchant_segment: p.merchantSegment,
      industry: p.industry,
      category: p.category,
      severity: p.severity,
      status: p.status,
      description: p.description,
      payment_method: p.paymentMethod || null,
      transaction_status: p.transactionStatus || null,
      frequency: p.frequency || null,
      supporting_info: p.supportingInfo || null,
      recommended_next_action: p.recommendedNextAction || null,
      internal_notes: p.internalNotes,
      is_demo_data: p.isDemoData,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    }));
    const { error: probErr } = await client.from('merchant_problems').upsert(problemRows, { onConflict: 'id' });
    if (probErr) throw probErr;
    syncedCounts.merchant_problems = problemRows.length;

    // 4. Problem Investigations
    if (db.investigations.length > 0) {
      const invRows = db.investigations.map((i) => ({
        id: idToUuid(i.id),
        problem_id: idToUuid(i.problemId),
        provider: i.provider,
        classification: i.classification,
        problem_summary: i.problemSummary,
        possible_causes: i.possibleCauses,
        missing_information: i.missingInformation,
        evidence: i.evidence,
        relevant_capabilities: i.relevantCapabilities,
        recommended_next_steps: i.recommendedNextSteps,
        merchant_communication: i.merchantCommunication,
        internal_team_notes: i.internalTeamNotes,
        troubleshooting_checklist: i.troubleshootingChecklist,
        created_at: i.createdAt,
      }));
      const { error: invErr } = await client.from('problem_investigations').upsert(invRows, { onConflict: 'id' });
      if (invErr) throw invErr;
      syncedCounts.problem_investigations = invRows.length;
    }

    // 5. Transactions (batch)
    const txnRows = db.transactions.map((t) => ({
      id: idToUuid(t.id),
      order_id: t.orderId,
      transaction_id: t.transactionId,
      occurred_at: t.timestamp,
      payment_method: t.paymentMethod,
      amount: t.amount,
      currency: t.currency,
      status: t.status,
      failure_reason: t.failureReason || null,
      merchant_segment: t.merchantSegment,
      source: t.source,
    }));
    const { error: txnErr } = await client.from('transactions').upsert(txnRows, { onConflict: 'id' });
    if (txnErr) throw txnErr;
    syncedCounts.transactions = txnRows.length;

    // 6. Knowledge Documents & Chunks
    const docRows = db.knowledgeDocuments.map((d) => ({
      id: idToUuid(d.id),
      title: d.title,
      source_url: d.sourceUrl,
      product_category: d.productCategory,
      document_type: d.documentType,
      extracted_content: d.extractedContent,
      verification_status: d.verificationStatus,
      source_version: d.sourceVersion,
      last_indexed_at: new Date(d.lastIndexedDate).toISOString(),
    }));
    const { error: docErr } = await client.from('knowledge_documents').upsert(docRows, { onConflict: 'id' });
    if (docErr) throw docErr;
    syncedCounts.knowledge_documents = docRows.length;

    const chunkRows = db.knowledgeChunks.map((c) => ({
      id: idToUuid(c.id),
      document_id: idToUuid(c.documentId),
      chunk_index: c.index,
      content: c.text,
      metadata: { keywords: c.keywords },
    }));
    if (chunkRows.length > 0) {
      const { error: chunkErr } = await client.from('knowledge_chunks').upsert(chunkRows, { onConflict: 'id' });
      if (chunkErr) throw chunkErr;
      syncedCounts.knowledge_chunks = chunkRows.length;
    }

    // 7. Solution Mappings
    const solRows = db.solutionMappings.map((s) => ({
      id: idToUuid(s.id),
      problem_id: s.problemId ? idToUuid(s.problemId) : null,
      problem_summary: s.problemSummary,
      problem_category: s.problemCategory,
      product_name: s.productName,
      feature_name: s.featureName,
      why_relevant: s.whyRelevant,
      supporting_doc_url: s.supportingDocUrl,
      prerequisites: s.prerequisites,
      recommended_action: s.recommendedAction,
      does_not_address: s.doesNotAddress,
      has_verified_capability: s.hasVerifiedCapability,
      verification_status: s.verificationStatus,
      is_demo_data: s.isDemoData,
      created_at: s.createdAt,
    }));
    const { error: solErr } = await client.from('solution_mappings').upsert(solRows, { onConflict: 'id' });
    if (solErr) throw solErr;
    syncedCounts.solution_mappings = solRows.length;

    // 8. Education Resources
    const eduRows = db.educationResources.map((e) => ({
      id: idToUuid(e.id),
      title: e.title,
      product_name: e.productName,
      feature_name: e.featureName,
      merchant_industry: e.merchantIndustry,
      content_type: e.contentType,
      body: e.body,
      source_citations: e.sourceCitations,
      factual_review_notes: e.factualReviewNotes,
      status: e.status,
      is_demo_data: e.isDemoData,
      created_at: e.createdAt,
    }));
    const { error: eduErr } = await client.from('education_resources').upsert(eduRows, { onConflict: 'id' });
    if (eduErr) throw eduErr;
    syncedCounts.education_resources = eduRows.length;

    // 9. Marketing Assets
    const mktRows = db.marketingAssets.map((m) => ({
      id: idToUuid(m.id),
      campaign_title: m.campaignTitle,
      asset_type: m.assetType,
      product_name: m.productName,
      target_audience: m.targetAudience,
      content: m.content,
      source_refs: m.sourceRefs,
      status: m.status,
      is_demo_data: m.isDemoData,
      created_at: m.createdAt,
    }));
    const { error: mktErr } = await client.from('marketing_assets').upsert(mktRows, { onConflict: 'id' });
    if (mktErr) throw mktErr;
    syncedCounts.marketing_assets = mktRows.length;

    // 10. Content Calendar
    const calRows = db.contentCalendar.map((c) => ({
      id: idToUuid(c.id),
      campaign: c.campaign,
      content_type: c.contentType,
      target_merchant: c.targetMerchant,
      owner: c.owner,
      publish_date: c.publishDate,
      status: c.status,
      approved: c.approved,
    }));
    const { error: calErr } = await client.from('content_calendar').upsert(calRows, { onConflict: 'id' });
    if (calErr) throw calErr;
    syncedCounts.content_calendar = calRows.length;

    // 11. Automation Workflows & Runs
    const wfRows = db.automationWorkflows.map((w) => ({
      id: w.id,
      name: w.name,
      description: w.description,
      webhook_env_key: 'BUILTIN_AI_WORKFLOW',
      last_status: w.lastStatus,
      last_run_at: w.lastRunAt || null,
    }));
    const { error: wfErr } = await client.from('automation_workflows').upsert(wfRows, { onConflict: 'id' });
    if (wfErr) throw wfErr;
    syncedCounts.automation_workflows = wfRows.length;

    if (db.automationRuns.length > 0) {
      const runRows = db.automationRuns.map((r) => ({
        id: idToUuid(r.id),
        workflow_id: r.workflowId,
        mode: 'demo',
        status: r.status,
        input_summary: r.inputSummary,
        output_payload: r.outputPreview,
        requires_approval: r.requiresApproval,
        approved: r.approved,
        started_at: r.startedAt,
        completed_at: r.completedAt,
      }));
      const { error: runErr } = await client.from('automation_runs').upsert(runRows, { onConflict: 'id' });
      if (runErr) throw runErr;
      syncedCounts.automation_runs = runRows.length;
    }

    // 12. Activity Logs
    const actRows = db.activityLogs.slice(0, 40).map((a) => ({
      id: idToUuid(a.id),
      actor: a.actor,
      event_type: a.type,
      message: a.message,
      is_demo_data: a.isDemoData,
      created_at: a.timestamp,
    }));
    const { error: actErr } = await client.from('activity_logs').upsert(actRows, { onConflict: 'id' });
    if (actErr) throw actErr;
    syncedCounts.activity_logs = actRows.length;

    return { ok: true, syncedCounts };
  } catch (err) {
    return {
      ok: false,
      syncedCounts: {},
      error: err instanceof Error ? err.message : 'Supabase sync failed.',
    };
  }
}
