import React, { useState } from 'react';
import { Download, ExternalLink, Plus, Trash2 } from 'lucide-react';
import type { ProblemCategory, ProductFeature, SolutionMapping, VerificationStatus } from '../types';
import { apiRequest, downloadCsv } from '../lib/utils';
import { Card, PrimaryButton, SecondaryButton, SectionHeader, verificationTextClass } from './ui/Primitives';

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

export function SolutionMappingView({
  mappings,
  prefillFeature,
  onClearPrefill,
  onRefreshState,
  onToast,
}: {
  mappings: SolutionMapping[];
  prefillFeature: ProductFeature | null;
  onClearPrefill: () => void;
  onRefreshState: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [showForm, setShowForm] = useState(Boolean(prefillFeature));
  const [catFilter, setCatFilter] = useState('All');
  const [form, setForm] = useState({
    problemSummary: prefillFeature?.relevantProblem || '',
    problemCategory: 'Payment status issues' as ProblemCategory,
    productName: (prefillFeature?.productName || 'Payment Gateway') as string,
    featureName: prefillFeature?.featureName || '',
    whyRelevant: prefillFeature?.merchantBenefit || '',
    supportingDocTitle: prefillFeature?.featureName || '',
    supportingDocUrl: prefillFeature?.documentationUrl || 'https://www.cashfree.com/docs/',
    prerequisites: 'Server-side API access',
    recommendedAction: '',
    doesNotAddress: prefillFeature?.limitations || '',
    hasVerifiedCapability: true,
    verificationStatus: (prefillFeature?.verificationStatus || 'Verified from official documentation') as VerificationStatus,
  });

  React.useEffect(() => {
    if (prefillFeature) {
      setShowForm(true);
      setForm({
        problemSummary: prefillFeature.relevantProblem,
        problemCategory: 'Payment failures',
        productName: prefillFeature.productName,
        featureName: prefillFeature.featureName,
        whyRelevant: prefillFeature.merchantBenefit,
        supportingDocTitle: `${prefillFeature.productName} Documentation`,
        supportingDocUrl: prefillFeature.documentationUrl,
        prerequisites: 'Active Cashfree integration in Sandbox/Production',
        recommendedAction: `Evaluate ${prefillFeature.featureName} against merchant logs and test in Sandbox.`,
        doesNotAddress: prefillFeature.limitations,
        hasVerifiedCapability: prefillFeature.verificationStatus === 'Verified from official documentation',
        verificationStatus: prefillFeature.verificationStatus,
      });
    }
  }, [prefillFeature]);

  const filtered = mappings.filter((m) => catFilter === 'All' || m.problemCategory === catFilter);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/solutions', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          prerequisites: form.prerequisites
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      await onRefreshState();
      setShowForm(false);
      onClearPrefill();
      onToast('success', 'Solution mapping saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not save mapping');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/solutions/${id}`, { method: 'DELETE' });
      await onRefreshState();
      onToast('info', 'Solution mapping removed.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleExport = () => {
    downloadCsv(
      'cashfree-solution-mappings.csv',
      ['Problem', 'Category', 'Product', 'Feature', 'Verified', 'Does Not Address', 'Doc URL'],
      filtered.map((m) => [
        m.problemSummary,
        m.problemCategory,
        m.productName,
        m.featureName,
        m.hasVerifiedCapability ? 'Yes' : 'No - Investigation required',
        m.doesNotAddress,
        m.supportingDocUrl,
      ])
    );
    onToast('success', 'Exported solution mappings CSV.');
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Cashfree Solution Mapping"
        subtitle="Map merchant problems to documented Cashfree capabilities—explicitly calling out prerequisites, limits, and cases where no verified capability exists."
        action={
          <>
            <SecondaryButton onClick={handleExport}>
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </SecondaryButton>
            <PrimaryButton onClick={() => setShowForm((s) => !s)}>
              <Plus className="w-4 h-4" />
              <span>{showForm ? 'Close' : 'Add Mapping'}</span>
            </PrimaryButton>
          </>
        }
      />

      {showForm && (
        <Card className="p-6">
          <h3 className="text-base font-semibold text-[#160B2E] mb-4">New Solution Mapping</h3>
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Merchant problem *</label>
              <input
                required
                value={form.problemSummary}
                onChange={(e) => setForm({ ...form, problemSummary: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Category</label>
              <select
                value={form.problemCategory}
                onChange={(e) => setForm({ ...form, problemCategory: e.target.value as ProblemCategory })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Product name</label>
              <input
                required
                value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Relevant feature *</label>
              <input
                required
                value={form.featureName}
                onChange={(e) => setForm({ ...form, featureName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Documentation URL</label>
              <input
                value={form.supportingDocUrl}
                onChange={(e) => setForm({ ...form, supportingDocUrl: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Why it is relevant *</label>
              <textarea
                required
                rows={2}
                value={form.whyRelevant}
                onChange={(e) => setForm({ ...form, whyRelevant: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Prerequisites (comma-separated)</label>
              <input
                value={form.prerequisites}
                onChange={(e) => setForm({ ...form, prerequisites: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Recommended action *</label>
              <input
                required
                value={form.recommendedAction}
                onChange={(e) => setForm({ ...form, recommendedAction: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#160B2E] mb-1">What the solution does NOT address *</label>
              <input
                required
                value={form.doesNotAddress}
                onChange={(e) => setForm({ ...form, doesNotAddress: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                id="has-cap"
                type="checkbox"
                checked={form.hasVerifiedCapability}
                onChange={(e) => setForm({ ...form, hasVerifiedCapability: e.target.checked })}
              />
              <label htmlFor="has-cap" className="text-xs text-[#160B2E]">
                Verified product capability exists in official documentation
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <SecondaryButton onClick={() => setShowForm(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit">Save Mapping</PrimaryButton>
            </div>
          </form>
        </Card>
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {['All', ...CATEGORIES].map((c) => (
          <button
            key={c}
            onClick={() => setCatFilter(c)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
              catFilter === c
                ? 'bg-[#230152] text-white border-[#230152]'
                : 'bg-white text-[#5A5470] border-[#E5E7F0] hover:text-[#160B2E]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filtered.map((m) => (
          <Card key={m.id} className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                    <span>{m.problemCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className={verificationTextClass(m.verificationStatus)}>
                      {m.verificationStatus}
                    </span>
                  </div>
                  <h3 className="text-[15px] font-semibold text-[#160B2E] mt-1 leading-snug">
                    {m.problemSummary}
                  </h3>
                </div>
                <button
                  onClick={() => handleDelete(m.id)}
                  className="p-1.5 text-[#7A7490] hover:text-[#B91C1C] rounded-lg cursor-pointer shrink-0"
                  aria-label="Delete mapping"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-[#FAFBFD] border border-[#E5E7F0] rounded-lg">
                <div className="text-xs text-[#6933D3] font-medium">{m.productName}</div>
                <div className="text-sm font-semibold text-[#160B2E] mt-0.5">{m.featureName}</div>
                {!m.hasVerifiedCapability && (
                  <p className="text-xs text-[#B45309] mt-1 font-medium">
                    No verified Cashfree product capability found — further investigation required.
                  </p>
                )}
              </div>

              <div className="space-y-2 text-[13px] text-[#322947]">
                <p><span className="font-medium text-[#160B2E]">Why relevant:</span> {m.whyRelevant}</p>
                <p><span className="font-medium text-[#160B2E]">Prerequisites:</span> {m.prerequisites.join('; ') || 'None specified'}</p>
                <p><span className="font-medium text-[#160B2E]">Recommended action:</span> {m.recommendedAction}</p>
                <p className="text-[#5A5470]">
                  <span className="font-medium text-[#160B2E]">Does not address:</span> {m.doesNotAddress}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EEF0F6] flex items-center justify-between gap-2 text-xs">
              <a
                href={m.supportingDocUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[#6933D3] hover:underline inline-flex items-center gap-1"
              >
                <span>{m.supportingDocTitle}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {m.isDemoData && <span className="text-[#7A7490]">Demo data</span>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
