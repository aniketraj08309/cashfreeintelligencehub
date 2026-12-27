import React, { useState } from 'react';
import { ArrowRight, Check, Clock, Download, Loader2, Play } from 'lucide-react';
import type { AutomationRun, AutomationWorkflow } from '../types';
import { apiRequest, downloadTextFile, formatDateTime } from '../lib/utils';
import { Card, PrimaryButton, SecondaryButton, SectionHeader, statusTextClass } from './ui/Primitives';

export function AutomationCentre({
  workflows,
  runs,
  githubActionsConfigured,
  onRefreshState,
  onToast,
}: {
  workflows: AutomationWorkflow[];
  runs: AutomationRun[];
  githubActionsConfigured: boolean;
  onRefreshState: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [runningId, setRunningId] = useState<string | null>(null);
  const [workflowYaml, setWorkflowYaml] = useState<string | null>(null);
  const [loadingYaml, setLoadingYaml] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>({
    'wf-product-gtm': 'Hosted Checkout · Eligible Payment Retries & Availability Alerts · Target: D2C Fashion Brands',
    'wf-doc-enablement': 'Payment Webhooks & GET /orders/{order_id}/payments documentation for Sales & CSM enablement',
    'wf-launch-calendar': 'Agent-ready Hosted Checkout / WebMCP launch · Target: Product & Engineering Leaders · Launch: 2027-01-15',
  });

  const handleLoadYaml = async () => {
    setLoadingYaml(true);
    try {
      const res = await fetch('/api/automations/github-workflow');
      if (!res.ok) throw new Error('Could not load workflow YAML.');
      const text = await res.text();
      setWorkflowYaml(text);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load workflow file.');
    } finally {
      setLoadingYaml(false);
    }
  };

  const handleDownloadYaml = async () => {
    try {
      const res = await fetch('/api/automations/github-workflow');
      if (!res.ok) throw new Error('Could not download workflow YAML.');
      const text = await res.text();
      downloadTextFile('hub-scheduled-automation.yml', text, 'text/yaml;charset=utf-8');
      onToast('success', 'Downloaded hub-scheduled-automation.yml.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleRun = async (wf: AutomationWorkflow) => {
    setRunningId(wf.id);
    try {
      const run = await apiRequest<AutomationRun>(`/api/automations/${wf.id}/run`, {
        method: 'POST',
        body: JSON.stringify({ inputSummary: inputs[wf.id] || wf.name }),
      });
      await onRefreshState();
      onToast('success', `Executed "${wf.name}". Review the output below and approve when ready.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Workflow failed');
    } finally {
      setRunningId(null);
    }
  };

  const handleApproveRun = async (runId: string) => {
    try {
      await apiRequest(`/api/automations/runs/${runId}/approve`, { method: 'PATCH' });
      await onRefreshState();
      onToast('success', 'Workflow output approved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Approval failed');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Automation Centre"
        subtitle="Three built-in AI workflows grounded in your Knowledge Base with automatic Supabase logging, human approval, and GitHub Actions scheduling."
      />

      <Card className="p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-3 max-w-3xl">
            <Clock className="w-5 h-5 text-[#6933D3] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                <span>GitHub Actions Scheduled Runner</span>
                <span aria-hidden="true">·</span>
                <span className={githubActionsConfigured ? 'font-medium text-[#008746]' : 'text-[#5A5470]'}>
                  {githubActionsConfigured ? 'Secret configured' : 'Awaiting AUTOMATION_CRON_SECRET'}
                </span>
              </div>
              <h3 className="text-[16px] font-semibold text-[#160B2E]">
                Daily schedule & manual dispatch
              </h3>
              <p className="text-sm text-[#5A5470] leading-relaxed">
                Runs daily at 09:00 IST (03:30 UTC) from{' '}
                <code className="font-mono text-xs text-[#160B2E] bg-[#FAFBFD] border border-[#E5E7F0] px-1.5 py-0.5 rounded">
                  .github/workflows/hub-scheduled-automation.yml
                </code>{' '}
                to re-index your Knowledge Base, sync Supabase, or trigger any built-in AI workflow via{' '}
                <code className="font-mono text-xs text-[#160B2E] bg-[#FAFBFD] border border-[#E5E7F0] px-1.5 py-0.5 rounded">
                  POST /api/automations/github-trigger
                </code>
                .
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <SecondaryButton onClick={handleLoadYaml} disabled={loadingYaml}>
              {loadingYaml ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{workflowYaml ? 'Reload YAML' : 'Preview YAML'}</span>
            </SecondaryButton>
            <SecondaryButton onClick={handleDownloadYaml}>
              <Download className="w-4 h-4" />
              <span>Download YAML</span>
            </SecondaryButton>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#322947] bg-[#FAFBFD] border border-[#EEF0F6] rounded-lg px-4 py-3">
          <div>
            <div className="font-semibold text-[#160B2E] mb-1">1. Server secret (AI Studio Settings → Secrets)</div>
            <p className="text-[#5A5470]">
              Add <code className="font-mono text-[#160B2E]">AUTOMATION_CRON_SECRET</code> (at least 16 random characters).
            </p>
          </div>
          <div>
            <div className="font-semibold text-[#160B2E] mb-1">2. GitHub repo secrets (Settings → Secrets → Actions)</div>
            <p className="text-[#5A5470]">
              Add <code className="font-mono text-[#160B2E]">HUB_APP_URL</code> (your https app URL) and the matching{' '}
              <code className="font-mono text-[#160B2E]">AUTOMATION_CRON_SECRET</code>.
            </p>
          </div>
        </div>

        {workflowYaml && (
          <pre className="text-[11.5px] font-mono bg-[#19003B] text-[#E9E6F7] p-4 rounded-lg overflow-auto max-h-[300px]">
            {workflowYaml}
          </pre>
        )}
      </Card>

      <div className="space-y-4">
        {workflows.map((wf) => (
          <Card key={wf.id} className="p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
              <div className="space-y-1 max-w-3xl">
                <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                  <span>Built-in AI Workflow</span>
                  <span aria-hidden="true">·</span>
                  <span className={statusTextClass(wf.lastStatus)}>{wf.lastStatus}</span>
                  {wf.lastRunAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Last run {formatDateTime(wf.lastRunAt)}</span>
                    </>
                  )}
                </div>
                <h3 className="text-[17px] font-semibold text-[#160B2E]">{wf.name}</h3>
                <p className="text-sm text-[#5A5470] leading-relaxed">{wf.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <PrimaryButton
                  onClick={() => handleRun(wf)}
                  disabled={runningId === wf.id}
                >
                  {runningId === wf.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  <span>{runningId === wf.id ? 'Running...' : 'Run Workflow'}</span>
                </PrimaryButton>
              </div>
            </div>

            {/* Workflow step chain */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#322947] bg-[#FAFBFD] border border-[#EEF0F6] rounded-lg px-4 py-3">
              {wf.steps.map((s, idx) => (
                <React.Fragment key={s}>
                  <span className="font-medium whitespace-nowrap">{s}</span>
                  {idx < wf.steps.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-[#9C97B0] shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A5470] mb-1">
                Workflow input brief
              </label>
              <input
                value={inputs[wf.id] || ''}
                onChange={(e) => setInputs((prev) => ({ ...prev, [wf.id]: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
          </Card>
        ))}
      </div>

      {/* Run History */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-[#160B2E]">Execution history</h3>
        <div className="space-y-4">
          {runs.map((run) => (
            <Card key={run.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF0F6]">
                <div>
                  <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[#160B2E]">{run.workflowName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{run.mode === 'builtin' ? 'Built-in AI Workflow' : 'Demo Seed'}</span>
                    <span aria-hidden="true">·</span>
                    <span className={statusTextClass(run.status)}>{run.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateTime(run.completedAt)}</span>
                  </div>
                  <p className="text-xs text-[#7A7490] mt-0.5">{run.inputSummary}</p>
                </div>
                {run.requiresApproval && (
                  run.approved ? (
                    <span className="text-xs font-medium text-[#008746]">Human approved</span>
                  ) : (
                    <SecondaryButton onClick={() => handleApproveRun(run.id)} className="!py-1.5 !px-3 !text-xs">
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve Output</span>
                    </SecondaryButton>
                  )
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {Object.entries(run.outputPreview).map(([k, v]) => (
                  <div key={k} className="p-3 bg-[#FAFBFD] border border-[#EEF0F6] rounded-lg">
                    <div className="font-semibold text-[#160B2E] capitalize mb-1">
                      {k.replace(/([A-Z])/g, ' $1')}
                    </div>
                    <p className="text-[#322947] whitespace-pre-wrap leading-relaxed">
                      {typeof v === 'string' ? v : JSON.stringify(v, null, 2)}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
