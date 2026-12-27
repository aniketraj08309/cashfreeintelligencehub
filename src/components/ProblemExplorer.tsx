import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  InvestigationResult,
  MerchantProblem,
  MerchantSegment,
  ProblemCategory,
  ProblemSeverity,
  ProblemStatus,
} from '../types';
import { apiRequest, downloadTextFile, formatDate, formatDateTime } from '../lib/utils';
import {
  Card,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  severityTextClass,
  statusTextClass,
  verificationTextClass,
} from './ui/Primitives';

const SEGMENTS: MerchantSegment[] = [
  'D2C and ecommerce',
  'Fashion and lifestyle',
  'Food and beverage',
  'Education',
  'SaaS',
  'Travel',
  'Subscription businesses',
  'Other',
];

const CATEGORIES: ProblemCategory[] = [
  'Payment failures',
  'Checkout abandonment',
  'Payment status issues',
  'Webhook issues',
  'Integration issues',
  'Payment performance',
  'Feature discovery',
  'Product understanding',
];

const STATUSES: ProblemStatus[] = [
  'New',
  'Investigating',
  'Solution identified',
  'Awaiting merchant information',
  'Resolved',
];

export function ProblemExplorer({
  problems,
  investigations,
  selectedProblemId,
  openNewFormSignal,
  onSelectProblem,
  onRefreshState,
  onToast,
  onGoToEducation,
  onGoToMarketing,
}: {
  problems: MerchantProblem[];
  investigations: InvestigationResult[];
  selectedProblemId: string | null;
  openNewFormSignal: number;
  onSelectProblem: (id: string | null) => void;
  onRefreshState: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
  onGoToEducation: (topic: string) => void;
  onGoToMarketing: (brief: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [showNewForm, setShowNewForm] = useState(false);
  const [investigatingId, setInvestigatingId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [saving, setSaving] = useState(false);

  // Sync top-bar "Submit Problem" CTA signal
  const lastSignalRef = React.useRef(openNewFormSignal);
  React.useEffect(() => {
    if (openNewFormSignal !== lastSignalRef.current) {
      lastSignalRef.current = openNewFormSignal;
      setShowNewForm(true);
    }
  }, [openNewFormSignal]);

  // New problem form state
  const [form, setForm] = useState({
    title: '',
    merchantName: '',
    merchantSegment: 'Fashion and lifestyle' as MerchantSegment,
    industry: 'D2C Apparel',
    category: 'Payment status issues' as ProblemCategory,
    severity: 'High' as ProblemSeverity,
    description: '',
    paymentMethod: 'UPI',
    transactionStatus: 'Pending / Mismatched',
    frequency: '',
    supportingInfo: '',
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return problems.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.merchantName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [problems, search, statusFilter, categoryFilter]);

  const activeProblem = useMemo(
    () => problems.find((p) => p.id === selectedProblemId) || filtered[0] || null,
    [problems, selectedProblemId, filtered]
  );

  const problemInvestigations = useMemo(() => {
    if (!activeProblem) return [];
    return investigations
      .filter((i) => i.problemId === activeProblem.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [investigations, activeProblem]);

  const activeInvestigation = problemInvestigations[0] || null;

  const handleLoadD2CDemo = () => {
    setShowNewForm(true);
    setForm({
      title: 'Customers complete payment attempts, but some orders remain unpaid',
      merchantName: 'AtelierKala D2C (Simulated)',
      merchantSegment: 'Fashion and lifestyle',
      industry: 'D2C Fashion & Apparel',
      category: 'Payment status issues',
      severity: 'High',
      description:
        'During our weekend sale, several shoppers on mobile UPI completed payment attempts and shared debit screenshots, yet our internal order system still marks those orders as Unpaid. Most updates currently rely on return_url browser redirects.',
      paymentMethod: 'UPI',
      transactionStatus: 'Pending / Mismatched',
      frequency: 'Intermittent during peak traffic (~6% of orders)',
      supportingInfo: 'Sample sandbox order IDs checked on browser redirect timeout. Webhook delivery logs not yet inspected.',
    });
  };

  const handleCsvAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      onToast('error', 'Supporting CSV must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const snippet = content.split(/\r?\n/).slice(0, 6).join('\n');
      setForm((prev) => ({
        ...prev,
        supportingInfo: `${prev.supportingInfo ? prev.supportingInfo + '\n\n' : ''}Attached CSV (${file.name}, first 5 rows preview):\n${snippet}`.slice(0, 2900),
      }));
      onToast('info', `Attached ${file.name} preview to supporting context.`);
    };
    reader.readAsText(file);
  };

  const handleCreateProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiRequest<MerchantProblem>('/api/problems', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await onRefreshState();
      onSelectProblem(created.id);
      setShowNewForm(false);
      setForm({
        title: '',
        merchantName: '',
        merchantSegment: 'D2C and ecommerce',
        industry: '',
        category: 'Payment failures',
        severity: 'Medium',
        description: '',
        paymentMethod: 'UPI',
        transactionStatus: '',
        frequency: '',
        supportingInfo: '',
      });
      onToast('success', 'Problem saved. Click "Run AI Investigation" to analyze using Cashfree docs.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save problem');
    } finally {
      setSaving(false);
    }
  };

  const handleInvestigate = async (problemId: string) => {
    setInvestigatingId(problemId);
    try {
      await apiRequest(`/api/problems/${problemId}/investigate`, { method: 'POST' });
      await onRefreshState();
      onToast('success', 'AI investigation complete using cited Cashfree documentation.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'AI investigation failed');
    } finally {
      setInvestigatingId(null);
    }
  };

  const handleStatusChange = async (problemId: string, status: ProblemStatus) => {
    try {
      await apiRequest(`/api/problems/${problemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefreshState();
      onToast('success', `Status updated to "${status}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleSaveEdit = async () => {
    if (!activeProblem) return;
    try {
      await apiRequest(`/api/problems/${activeProblem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: editTitle, description: editDescription }),
      });
      await onRefreshState();
      setEditing(false);
      onToast('success', 'Problem details updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProblem || !noteText.trim()) return;
    try {
      await apiRequest(`/api/problems/${activeProblem.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ text: noteText.trim() }),
      });
      setNoteText('');
      await onRefreshState();
      onToast('success', 'Internal note saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save note');
    }
  };

  const handleToggleChecklist = async (invId: string, index: number, done: boolean) => {
    try {
      await apiRequest(`/api/investigations/${invId}/checklist`, {
        method: 'PATCH',
        body: JSON.stringify({ index, done }),
      });
      await onRefreshState();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not update checklist');
    }
  };

  const handleDeleteProblem = async (id: string) => {
    try {
      await apiRequest(`/api/problems/${id}`, { method: 'DELETE' });
      await onRefreshState();
      onSelectProblem(null);
      onToast('info', 'Problem removed.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleExportReport = () => {
    if (!activeProblem) return;
    const inv = activeInvestigation;
    const lines = [
      `# Merchant Problem Investigation Report`,
      `**Generated:** ${new Date().toISOString()}`,
      `**Data Notice:** Demo/Simulated merchant record`,
      ``,
      `## Problem`,
      `- **Title:** ${activeProblem.title}`,
      `- **Merchant:** ${activeProblem.merchantName} (${activeProblem.merchantSegment} / ${activeProblem.industry})`,
      `- **Category:** ${activeProblem.category}`,
      `- **Severity:** ${activeProblem.severity}`,
      `- **Status:** ${activeProblem.status}`,
      `- **Description:** ${activeProblem.description}`,
      ``,
    ];
    if (inv) {
      lines.push(
        `## Investigation Summary (${inv.provider})`,
        inv.problemSummary,
        ``,
        `### Possible Causes (Hypotheses — Not Confirmed Diagnoses)`,
        ...inv.possibleCauses.map((c) => `- **${c.cause}** (${c.likelihoodNote}): ${c.requiresCheck}`),
        ``,
        `### Missing Information`,
        ...inv.missingInformation.map((m) => `- ${m}`),
        ``,
        `### Cited Documentation Evidence`,
        ...inv.evidence.map((e) => `- [${e.title}](${e.sourceUrl}) — ${e.verificationStatus}`),
        ``,
        `### Recommended Next Steps`,
        ...inv.recommendedNextSteps.map((s, i) => `${i + 1}. ${s}`),
        ``,
        `### Merchant-Friendly Explanation`,
        inv.merchantCommunication,
        ``,
        `### Internal Team Notes`,
        ...inv.internalTeamNotes.map((n) => `- ${n}`)
      );
    }
    downloadTextFile(`${activeProblem.id}-report.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
    onToast('success', 'Downloaded investigation report (.md).');
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Merchant Problem Explorer"
        subtitle="Submit merchant issues, retrieve supporting Cashfree documentation, evaluate possible causes, and manage verified resolution steps."
        action={
          <>
            <SecondaryButton onClick={handleLoadD2CDemo}>
              <span>Load D2C Fashion Scenario</span>
            </SecondaryButton>
            <PrimaryButton onClick={() => setShowNewForm((s) => !s)}>
              <Plus className="w-4 h-4" />
              <span>{showNewForm ? 'Close Form' : 'New Problem'}</span>
            </PrimaryButton>
          </>
        }
      />

      {showNewForm && (
        <Card className="p-6">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-[#160B2E]">Submit Merchant Problem</h3>
            <p className="text-xs text-[#5A5470] mt-0.5">
              Never include card numbers, CVVs, UPI PINs, OTPs, or production API secrets. Use simulated or redacted order IDs only.
            </p>
          </div>
          <form onSubmit={handleCreateProblem} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Problem title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Orders stay unpaid after customer completes UPI payment"
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6933D3]/30 focus:border-[#6933D3]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Merchant name</label>
              <input
                value={form.merchantName}
                onChange={(e) => setForm({ ...form, merchantName: e.target.value })}
                placeholder="e.g., VastraLane Studio (Demo)"
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6933D3]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Merchant segment *</label>
              <select
                value={form.merchantSegment}
                onChange={(e) => setForm({ ...form, merchantSegment: e.target.value as MerchantSegment })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                {SEGMENTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Merchant industry *</label>
              <input
                required
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                placeholder="e.g., D2C Apparel & Footwear"
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Problem category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ProblemCategory })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Payment method</label>
              <input
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                placeholder="UPI, Credit Card, Net Banking..."
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Transaction status</label>
              <input
                value={form.transactionStatus}
                onChange={(e) => setForm({ ...form, transactionStatus: e.target.value })}
                placeholder="Pending, Failed, Mismatched..."
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Severity</label>
              <select
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value as ProblemSeverity })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Problem description *</label>
              <textarea
                required
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe what the merchant and shoppers experienced, when it happens, and how orders are currently updated..."
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Frequency</label>
              <input
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                placeholder="e.g., Peak hours, ~6% of orders"
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#160B2E]">Supporting info (optional)</label>
                <label className="text-xs font-medium text-[#6933D3] hover:text-[#5824BF] inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Attach CSV preview</span>
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvAttach} className="hidden" />
                </label>
              </div>
              <input
                value={form.supportingInfo}
                onChange={(e) => setForm({ ...form, supportingInfo: e.target.value })}
                placeholder="Logs note, redirect behavior, sandbox test results..."
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3 flex items-center justify-end gap-2 pt-2">
              <SecondaryButton onClick={() => setShowNewForm(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Save Merchant Problem</span>
              </PrimaryButton>
            </div>
          </form>
        </Card>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7A7490] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search problems by title, merchant, or description..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E7F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6933D3]/25"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-[#E5E7F0] rounded-lg"
        >
          <option value="All">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-[#E5E7F0] rounded-lg"
        >
          <option value="All">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Master-detail investigation workbench */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching merchant problems"
          description="Try clearing your search filters or submit a new problem to begin an investigation."
          action={<PrimaryButton onClick={() => setShowNewForm(true)}>Submit Problem</PrimaryButton>}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left queue */}
          <Card className="xl:col-span-4 divide-y divide-[#EEF0F6] overflow-hidden">
            {filtered.map((p) => {
              const isSelected = activeProblem?.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    onSelectProblem(p.id);
                    setEditing(false);
                  }}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#F5F2FD]' : 'bg-white hover:bg-[#FAFBFD]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-[#160B2E] leading-snug line-clamp-2">
                      {p.title}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                    <span>{p.merchantSegment}</span>
                    <span aria-hidden="true">·</span>
                    <span className={severityTextClass(p.severity)}>{p.severity}</span>
                  </div>
                  <div className="mt-1 text-xs flex items-center justify-between gap-2">
                    <span className={statusTextClass(p.status)}>{p.status}</span>
                    <span className="text-[#7A7490] tabular-nums">{formatDate(p.updatedAt)}</span>
                  </div>
                </button>
              );
            })}
          </Card>

          {/* Right detail & AI Investigation pane */}
          {activeProblem && (
            <div className="xl:col-span-8 space-y-5">
              <Card className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-4 border-b border-[#EEF0F6]">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                      <span>{activeProblem.merchantName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeProblem.merchantSegment}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeProblem.category}</span>
                      {activeProblem.isDemoData && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#6933D3] font-medium">Demo Data</span>
                        </>
                      )}
                    </div>
                    {editing ? (
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full px-3 py-1.5 text-base font-semibold border border-[#D8DBE8] rounded-lg"
                      />
                    ) : (
                      <h3 className="text-lg font-semibold text-[#160B2E] leading-snug">
                        {activeProblem.title}
                      </h3>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label="Problem status"
                      value={activeProblem.status}
                      onChange={(e) => handleStatusChange(activeProblem.id, e.target.value as ProblemStatus)}
                      className="px-2.5 py-1.5 text-xs font-medium border border-[#E5E7F0] rounded-lg bg-white"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <SecondaryButton onClick={handleExportReport} className="!py-1.5 !px-3 !text-xs">
                      <Download className="w-3.5 h-3.5" />
                      <span>Export</span>
                    </SecondaryButton>
                    <button
                      onClick={() => handleDeleteProblem(activeProblem.id)}
                      className="p-1.5 text-[#7A7490] hover:text-[#B91C1C] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label="Delete problem"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {editing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={4}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
                      />
                      <div className="flex gap-2">
                        <PrimaryButton onClick={handleSaveEdit} className="!py-1.5 !px-3 !text-xs">Save changes</PrimaryButton>
                        <SecondaryButton onClick={() => setEditing(false)} className="!py-1.5 !px-3 !text-xs">Cancel</SecondaryButton>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-[#322947] leading-relaxed">{activeProblem.description}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs text-[#5A5470]">
                        <div>
                          <span className="text-[#7A7490] block">Payment method</span>
                          <span className="font-medium text-[#160B2E]">{activeProblem.paymentMethod || 'Not specified'}</span>
                        </div>
                        <div>
                          <span className="text-[#7A7490] block">Reported status</span>
                          <span className="font-medium text-[#160B2E]">{activeProblem.transactionStatus || 'Not specified'}</span>
                        </div>
                        <div>
                          <span className="text-[#7A7490] block">Frequency</span>
                          <span className="font-medium text-[#160B2E]">{activeProblem.frequency || 'Not specified'}</span>
                        </div>
                      </div>
                      {activeProblem.supportingInfo && (
                        <div className="pt-2 text-xs text-[#5A5470]">
                          <span className="text-[#7A7490] block mb-1">Supporting information</span>
                          <p className="whitespace-pre-wrap font-mono text-[11.5px] bg-[#FAFBFD] border border-[#EEF0F6] rounded-lg p-2.5 text-[#322947]">
                            {activeProblem.supportingInfo}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-[#EEF0F6] flex flex-wrap items-center gap-2.5">
                  <PrimaryButton
                    onClick={() => handleInvestigate(activeProblem.id)}
                    disabled={investigatingId === activeProblem.id}
                  >
                    {investigatingId === activeProblem.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {investigatingId === activeProblem.id
                        ? 'Investigating with docs...'
                        : activeInvestigation
                        ? 'Re-run AI Investigation'
                        : 'Run AI Investigation'}
                    </span>
                  </PrimaryButton>
                  {!editing && (
                    <SecondaryButton
                      onClick={() => {
                        setEditTitle(activeProblem.title);
                        setEditDescription(activeProblem.description);
                        setEditing(true);
                      }}
                    >
                      Edit description
                    </SecondaryButton>
                  )}
                  <SecondaryButton onClick={() => onGoToEducation(activeProblem.title)}>
                    Generate FAQ
                  </SecondaryButton>
                  <SecondaryButton
                    onClick={() =>
                      onGoToMarketing(`Follow-up merchant communication for: ${activeProblem.title}`)
                    }
                  >
                    Draft Follow-up Email
                  </SecondaryButton>
                </div>
              </Card>

              {/* Structured AI Investigation Output */}
              {activeInvestigation ? (
                <Card className="p-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EEF0F6]">
                    <div>
                      <h4 className="text-base font-semibold text-[#160B2E]">
                        Investigation output
                      </h4>
                      <div className="text-xs text-[#5A5470] mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>{activeInvestigation.provider}</span>
                        <span aria-hidden="true">·</span>
                        <span>Classified as {activeInvestigation.classification}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatDateTime(activeInvestigation.createdAt)}</span>
                      </div>
                    </div>
                    <span className="text-xs text-[#5A5470]">
                      Not auto-resolved · Requires human verification
                    </span>
                  </div>

                  {/* Problem summary */}
                  <section>
                    <h5 className="text-sm font-semibold text-[#160B2E] mb-1.5">Problem summary</h5>
                    <p className="text-sm text-[#322947] leading-relaxed">
                      {activeInvestigation.problemSummary}
                    </p>
                  </section>

                  {/* Possible causes */}
                  <section>
                    <h5 className="text-sm font-semibold text-[#160B2E] mb-1">
                      Possible causes (hypotheses, not confirmed diagnoses)
                    </h5>
                    <p className="text-xs text-[#5A5470] mb-3">
                      Verify each hypothesis against authoritative order APIs and server logs before concluding root cause.
                    </p>
                    <div className="divide-y divide-[#EEF0F6] border border-[#E5E7F0] rounded-lg overflow-hidden">
                      {activeInvestigation.possibleCauses.map((c, idx) => (
                        <div key={idx} className="p-3.5 bg-white">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-medium text-[#160B2E]">{c.cause}</span>
                            <span className="text-xs text-[#6933D3]">{c.likelihoodNote}</span>
                          </div>
                          <p className="text-xs text-[#5A5470] mt-1">{c.requiresCheck}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Missing Information */}
                  {activeInvestigation.missingInformation.length > 0 && (
                    <section>
                      <h5 className="text-sm font-semibold text-[#160B2E] mb-2">Missing information to request</h5>
                      <ul className="list-disc list-inside space-y-1 text-sm text-[#322947]">
                        {activeInvestigation.missingInformation.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Evidence */}
                  <section>
                    <h5 className="text-sm font-semibold text-[#160B2E] mb-2">
                      Evidence & supporting Cashfree documentation
                    </h5>
                    <div className="space-y-2.5">
                      {activeInvestigation.evidence.map((ev, i) => (
                        <div key={i} className="p-3.5 bg-[#FAFBFD] border border-[#E5E7F0] rounded-lg">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <a
                              href={ev.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sm font-medium text-[#6933D3] hover:underline inline-flex items-center gap-1"
                            >
                              <span>{ev.title}</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <span className={`text-xs ${verificationTextClass(ev.verificationStatus)}`}>
                              {ev.verificationStatus}
                            </span>
                          </div>
                          <p className="text-xs text-[#5A5470] mt-1.5 leading-relaxed">{ev.excerpt}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Relevant Cashfree capability */}
                  <section>
                    <h5 className="text-sm font-semibold text-[#160B2E] mb-2">
                      Relevant Cashfree capabilities
                    </h5>
                    {activeInvestigation.noVerifiedSolutionNote && (
                      <div className="mb-3 p-3 text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg">
                        {activeInvestigation.noVerifiedSolutionNote}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activeInvestigation.relevantCapabilities.map((cap, i) => (
                        <div key={i} className="p-3.5 border border-[#E5E7F0] rounded-lg bg-white">
                          <div className="text-xs text-[#5A5470]">{cap.productName}</div>
                          <div className="text-sm font-semibold text-[#160B2E] mt-0.5">{cap.featureName}</div>
                          <p className="text-xs text-[#322947] mt-1.5 leading-relaxed">{cap.whyRelevant}</p>
                          <p className="text-xs text-[#7A7490] mt-1.5">Limit: {cap.limitations}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Recommended Next Steps */}
                  <section>
                    <h5 className="text-sm font-semibold text-[#160B2E] mb-2">Recommended next steps</h5>
                    <ol className="list-decimal list-inside space-y-1.5 text-sm text-[#322947]">
                      {activeInvestigation.recommendedNextSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </section>

                  {/* Interactive Troubleshooting Checklist */}
                  <section>
                    <h5 className="text-sm font-semibold text-[#160B2E] mb-2">
                      Internal troubleshooting checklist
                    </h5>
                    <div className="divide-y divide-[#EEF0F6] border border-[#E5E7F0] rounded-lg">
                      {activeInvestigation.troubleshootingChecklist.map((c, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleToggleChecklist(activeInvestigation.id, idx, !c.done)}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFBFD] cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 text-sm">
                            {c.done ? (
                              <CheckSquare className="w-4 h-4 text-[#00AD5B] shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-[#7A7490] shrink-0" />
                            )}
                            <span className={c.done ? 'line-through text-[#7A7490]' : 'text-[#160B2E]'}>
                              {c.item}
                            </span>
                          </div>
                          <span className="text-xs text-[#5A5470] whitespace-nowrap shrink-0">
                            {c.owner}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Merchant communication */}
                  <section>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <h5 className="text-sm font-semibold text-[#160B2E]">
                        Merchant communication draft
                      </h5>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(activeInvestigation.merchantCommunication);
                          onToast('success', 'Copied merchant explanation.');
                        }}
                        className="text-xs font-medium text-[#6933D3] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </button>
                    </div>
                    <p className="text-sm text-[#322947] leading-relaxed bg-[#FAFBFD] border border-[#E5E7F0] rounded-lg p-4">
                      {activeInvestigation.merchantCommunication}
                    </p>
                  </section>

                  {/* Internal team notes */}
                  <section>
                    <h5 className="text-sm font-semibold text-[#160B2E] mb-1.5">Internal team notes</h5>
                    <ul className="list-disc list-inside space-y-1 text-sm text-[#5A5470]">
                      {activeInvestigation.internalTeamNotes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                  </section>
                </Card>
              ) : (
                <EmptyState
                  title="No investigation run yet"
                  description="Run an AI investigation to classify this problem, retrieve Cashfree docs, list possible causes, and draft a merchant-ready response."
                  action={
                    <PrimaryButton onClick={() => handleInvestigate(activeProblem.id)}>
                      <Sparkles className="w-4 h-4" />
                      <span>Run AI Investigation</span>
                    </PrimaryButton>
                  }
                />
              )}

              {/* Internal Notes Log */}
              <Card className="p-5">
                <h4 className="text-sm font-semibold text-[#160B2E] mb-3">
                  Team notes & history ({activeProblem.internalNotes.length})
                </h4>
                <form onSubmit={handleAddNote} className="flex gap-2 mb-4">
                  <input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add internal engineering, CSM, or verification note..."
                    className="flex-1 px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
                  />
                  <SecondaryButton type="submit">Add Note</SecondaryButton>
                </form>
                {activeProblem.internalNotes.length === 0 ? (
                  <p className="text-xs text-[#7A7490]">No internal notes recorded yet.</p>
                ) : (
                  <ul className="divide-y divide-[#EEF0F6]">
                    {activeProblem.internalNotes.map((n) => (
                      <li key={n.id} className="py-2.5 text-sm">
                        <p className="text-[#322947]">{n.text}</p>
                        <div className="text-xs text-[#7A7490] mt-1">
                          {n.author} · <span className="tabular-nums">{formatDateTime(n.createdAt)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
