import React, { useState } from 'react';
import { CreditCard, Database, Download, Loader2, RefreshCw, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import type { WorkspaceState } from '../types';
import { apiRequest, downloadTextFile } from '../lib/utils';
import { Card, PrimaryButton, SecondaryButton, SectionHeader } from './ui/Primitives';

interface SupabaseCheckResult {
  configured: boolean;
  hasUrl: boolean;
  hasAnonKey: boolean;
  hasServiceKey: boolean;
  connected?: boolean;
  schemaReady?: boolean;
  tableCounts?: Record<string, number>;
  message?: string;
}

export function SettingsView({
  state,
  onRefreshState,
  onToast,
}: {
  state: WorkspaceState;
  onRefreshState: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [schemaSql, setSchemaSql] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [checkingDb, setCheckingDb] = useState(false);
  const [syncingDb, setSyncingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState<SupabaseCheckResult | null>(null);
  const [cfAmount, setCfAmount] = useState('1499');
  const [cfOrderId, setCfOrderId] = useState('');
  const [cfBusy, setCfBusy] = useState(false);
  const [cfResult, setCfResult] = useState<Record<string, unknown> | null>(null);

  const handleCreateSandboxOrder = async () => {
    setCfBusy(true);
    try {
      const order = await apiRequest<Record<string, unknown>>('/api/cashfree/orders', {
        method: 'POST',
        body: JSON.stringify({ orderAmount: Number(cfAmount) || 1499 }),
      });
      setCfResult({ action: 'POST /orders (Sandbox)', ...order });
      if (typeof order.order_id === 'string') setCfOrderId(order.order_id);
      await onRefreshState();
      onToast('success', `Created Sandbox order ${String(order.order_id || '')}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Sandbox order creation failed.');
    } finally {
      setCfBusy(false);
    }
  };

  const handleLookupSandboxOrder = async () => {
    if (!cfOrderId.trim()) return;
    setCfBusy(true);
    try {
      const details = await apiRequest<Record<string, unknown>>(
        `/api/cashfree/orders/${encodeURIComponent(cfOrderId.trim())}`
      );
      setCfResult({ action: 'GET /orders/{order_id} + /payments', ...details });
      onToast('success', `Fetched authoritative status for ${cfOrderId.trim()}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Order lookup failed.');
    } finally {
      setCfBusy(false);
    }
  };

  const handleTestSupabase = async () => {
    setCheckingDb(true);
    try {
      const res = await apiRequest<SupabaseCheckResult>('/api/supabase/status');
      setDbStatus(res);
      if (res.connected && res.schemaReady) {
        onToast('success', 'Connected to Supabase and verified all core tables.');
      } else {
        onToast('info', res.message || 'Check Supabase setup steps.');
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setCheckingDb(false);
    }
  };

  const handleSyncSupabase = async () => {
    setSyncingDb(true);
    try {
      const res = await apiRequest<{ ok: boolean; syncedCounts: Record<string, number>; error?: string }>(
        '/api/supabase/sync',
        { method: 'POST' }
      );
      if (res.ok) {
        const total = Object.values(res.syncedCounts).reduce((a, b) => a + b, 0);
        onToast('success', `Synced ${total} records to Supabase PostgreSQL.`);
        await handleTestSupabase();
        await onRefreshState();
      } else {
        onToast('error', res.error || 'Sync failed.');
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncingDb(false);
    }
  };

  const handleViewSchema = async () => {
    try {
      const res = await fetch('/api/supabase-schema');
      const sql = await res.text();
      setSchemaSql(sql);
    } catch {
      onToast('error', 'Could not load Supabase schema file.');
    }
  };

  const handleDownloadSchema = async () => {
    const res = await fetch('/api/supabase-schema');
    const sql = await res.text();
    downloadTextFile('supabase-schema.sql', sql, 'application/sql;charset=utf-8');
    onToast('success', 'Downloaded supabase-schema.sql (17 tables + pgvector + RLS).');
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await apiRequest('/api/settings/reset', { method: 'POST' });
      await onRefreshState();
      onToast('success', 'Workspace reset to initial demo seed data.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetting(false);
    }
  };

  const integrations = [
    {
      name: 'Supabase PostgreSQL + pgvector',
      configured: state.supabaseConfigured,
      note: 'Configured via server secrets (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY).',
    },
    {
      name: 'Gemini API (Server-side Interactions API)',
      configured: state.geminiConfigured,
      note: 'Configured via server environment secret (GEMINI_API_KEY). Powers grounded investigations, insights, education, and marketing generation.',
    },
    {
      name: 'OpenAI API (Optional Alternative)',
      configured: state.openaiConfigured,
      note: 'Optional server environment variable (OPENAI_API_KEY) for production multi-provider routing.',
    },
    {
      name: 'Cashfree Sandbox API',
      configured: state.sandboxConnected,
      note: 'Sandbox credentials only. Never request or store production payment keys in this prototype.',
    },
    {
      name: 'GitHub Actions Scheduled Runner',
      configured: state.githubActionsConfigured,
      note: 'Secured via server secret (AUTOMATION_CRON_SECRET, 16+ chars) for scheduled Knowledge Base re-indexing, Supabase sync, and workflow triggers.',
    },
    {
      name: 'Resend Email Delivery (Optional)',
      configured: state.resendConfigured,
      note: 'All outbound campaigns require preview and human approval before delivery.',
    },
    {
      name: 'PostHog Analytics (Optional)',
      configured: state.posthogConfigured,
      note: 'Product usage events only — never send sensitive payment fields.',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings & Governance"
        subtitle="Review server-side integration status, security guardrails, Supabase deployment schema, and demo workspace controls."
      />

      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-[#6933D3] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#160B2E]">
                Supabase Connection & Sync
              </h3>
              <p className="text-xs text-[#5A5470] mt-0.5">
                {state.supabaseConfigured
                  ? 'Auto-sync is active: every new problem, AI investigation, CSV import, doc, and asset automatically updates your Supabase tables.'
                  : 'Reads credentials strictly from server environment secrets. Add them in AI Studio Settings → Secrets, run the SQL schema in Supabase, then test and sync here.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <SecondaryButton onClick={handleTestSupabase} disabled={checkingDb}>
              {checkingDb ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span>{checkingDb ? 'Checking...' : 'Test Connection'}</span>
            </SecondaryButton>
            <PrimaryButton onClick={handleSyncSupabase} disabled={syncingDb || !state.supabaseConfigured}>
              {syncingDb ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              <span>{syncingDb ? 'Syncing...' : 'Sync Data to Supabase'}</span>
            </PrimaryButton>
          </div>
        </div>

        {dbStatus && (
          <div className="p-4 bg-[#FAFBFD] border border-[#E5E7F0] rounded-lg space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`font-semibold ${dbStatus.connected && dbStatus.schemaReady ? 'text-[#008746]' : 'text-[#B45309]'}`}>
                {dbStatus.connected && dbStatus.schemaReady ? 'Connected & Ready' : dbStatus.connected ? 'Schema Missing' : 'Not Connected'}
              </span>
              <span className="text-[#5A5470]">SUPABASE_URL: {dbStatus.hasUrl ? 'Set' : 'Missing'}</span>
              <span className="text-[#5A5470]">SUPABASE_ANON_KEY: {dbStatus.hasAnonKey ? 'Set' : 'Missing'}</span>
              <span className="text-[#5A5470]">SUPABASE_SERVICE_ROLE_KEY: {dbStatus.hasServiceKey ? 'Set' : 'Missing'}</span>
            </div>
            {dbStatus.message && <p className="text-[#322947]">{dbStatus.message}</p>}
            {dbStatus.tableCounts && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                {Object.entries(dbStatus.tableCounts).map(([table, count]) => (
                  <div key={table} className="px-2.5 py-1.5 bg-white border border-[#E5E7F0] rounded text-[11.5px] flex items-center justify-between gap-2">
                    <span className="text-[#5A5470] truncate">{table}</span>
                    <span className="font-mono font-semibold text-[#160B2E] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <CreditCard className="w-5 h-5 text-[#00AD5B] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#160B2E]">
                Cashfree Sandbox API & Webhook Listener
              </h3>
              <p className="text-xs text-[#5A5470] mt-0.5">
                {state.sandboxConnected
                  ? 'Sandbox TEST credentials detected on server. Create synthetic test orders and inspect authoritative payment status directly.'
                  : 'Add CASHFREE_SANDBOX_APP_ID and CASHFREE_SANDBOX_SECRET_KEY (TEST keys only) in AI Studio Settings → Secrets to test live Sandbox calls.'}
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-medium whitespace-nowrap shrink-0 ${
              state.sandboxConnected ? 'text-[#008746]' : 'text-[#5A5470]'
            }`}
          >
            {state.sandboxConnected ? 'Sandbox Ready' : 'Not Configured'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              step="1"
              value={cfAmount}
              onChange={(e) => setCfAmount(e.target.value)}
              placeholder="Amount (INR)"
              className="w-32 px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg tabular-nums"
            />
            <PrimaryButton
              onClick={handleCreateSandboxOrder}
              disabled={cfBusy || !state.sandboxConnected}
              className="flex-1"
            >
              {cfBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Create Test Order</span>
            </PrimaryButton>
          </div>
          <div className="flex gap-2">
            <input
              value={cfOrderId}
              onChange={(e) => setCfOrderId(e.target.value)}
              placeholder="Order ID (e.g., CF_HUB_TEST_...)"
              className="flex-1 px-3 py-2 text-sm font-mono border border-[#D8DBE8] rounded-lg"
            />
            <SecondaryButton
              onClick={handleLookupSandboxOrder}
              disabled={cfBusy || !state.sandboxConnected || !cfOrderId.trim()}
            >
              <Search className="w-4 h-4" />
              <span>Verify Status</span>
            </SecondaryButton>
          </div>
        </div>

        <div className="text-xs text-[#5A5470]">
          Webhook endpoint (HMAC-SHA256 raw-body verified):{' '}
          <code className="font-mono text-[#160B2E] bg-[#FAFBFD] border border-[#E5E7F0] px-1.5 py-0.5 rounded">
            /api/webhooks/cashfree
          </code>
        </div>

        {cfResult && (
          <pre className="text-[11.5px] font-mono bg-[#19003B] text-[#E9E6F7] p-4 rounded-lg overflow-auto max-h-[260px]">
            {JSON.stringify(cfResult, null, 2)}
          </pre>
        )}
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#00AD5B] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-semibold text-[#160B2E]">
              Security, privacy & data accuracy standards
            </h3>
            <p className="text-sm text-[#5A5470] mt-0.5">
              This prototype is an independent Product Marketing & Merchant Intelligence demonstration using publicly available Cashfree documentation and synthetic data.
            </p>
          </div>
        </div>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs text-[#322947] list-disc list-inside pt-2">
          <li>API keys remain exclusively on the server and are never exposed to the browser.</li>
          <li>Card numbers, CVVs, UPI PINs, and OTPs are never requested, accepted, or stored.</li>
          <li>CSV uploads automatically strip sensitive column names before ingestion.</li>
          <li>Pending payment states are never classified as confirmed failures.</li>
          <li>AI hypotheses are never auto-marked as confirmed root causes or auto-resolved.</li>
          <li>All outbound marketing and workflow assets require human approval.</li>
        </ul>
      </Card>

      <Card className="p-6">
        <h3 className="text-base font-semibold text-[#160B2E] mb-3">
          Environment integration readiness
        </h3>
        <div className="divide-y divide-[#EEF0F6]">
          {integrations.map((item) => (
            <div key={item.name} className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-[#160B2E]">{item.name}</div>
                <div className="text-xs text-[#5A5470] mt-0.5">{item.note}</div>
              </div>
              <span
                className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                  item.configured ? 'text-[#008746]' : 'text-[#5A5470]'
                }`}
              >
                {item.configured ? 'Configured' : 'Demo mode / Optional'}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#160B2E]">
              Supabase PostgreSQL + pgvector Deployment Schema
            </h3>
            <p className="text-xs text-[#5A5470] mt-0.5">
              Includes all 17 relational tables, vector embedding column, indexes, and Row Level Security (RLS) policies.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <SecondaryButton onClick={handleViewSchema}>
              {schemaSql ? 'Reload Schema' : 'Preview SQL'}
            </SecondaryButton>
            <PrimaryButton onClick={handleDownloadSchema}>
              <Download className="w-4 h-4" />
              <span>Download SQL</span>
            </PrimaryButton>
          </div>
        </div>
        {schemaSql && (
          <pre className="text-[11.5px] font-mono bg-[#19003B] text-[#E9E6F7] p-4 rounded-lg overflow-auto max-h-[340px]">
            {schemaSql}
          </pre>
        )}
      </Card>

      <Card className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#160B2E]">Reset Demo Workspace</h3>
          <p className="text-xs text-[#5A5470] mt-0.5">
            Restores the seeded D2C Fashion end-to-end scenario, 180 synthetic transactions, and sample product/marketing records.
          </p>
        </div>
        <SecondaryButton onClick={handleResetDemo} disabled={resetting}>
          <RotateCcw className="w-4 h-4" />
          <span>{resetting ? 'Resetting...' : 'Reset Demo Data'}</span>
        </SecondaryButton>
      </Card>
    </div>
  );
}
