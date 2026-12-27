import React, { useState } from 'react';
import { Check, Download, ExternalLink, Loader2, Sparkles, Trash2 } from 'lucide-react';
import type { EducationResource, ProductFeature } from '../types';
import { apiRequest, downloadTextFile, formatDate } from '../lib/utils';
import { Card, PrimaryButton, SecondaryButton, SectionHeader, statusTextClass } from './ui/Primitives';

const CONTENT_TYPES: EducationResource['contentType'][] = [
  'Product explainer',
  'FAQ',
  'Integration guide',
  'Troubleshooting guide',
  'Merchant onboarding guide',
  'Feature announcement article',
  'Email explainer',
  'Short video script',
  'Step-by-step tutorial',
];

export function EducationCentre({
  resources,
  products,
  prefillTopic,
  onClearPrefill,
  onRefreshState,
  onToast,
}: {
  resources: EducationResource[];
  products: ProductFeature[];
  prefillTopic: string;
  onClearPrefill: () => void;
  onRefreshState: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(resources[0]?.id || '');
  const [generating, setGenerating] = useState(false);
  const [editingBody, setEditingBody] = useState<string | null>(null);
  const [form, setForm] = useState({
    productName: 'Hosted Checkout',
    featureName: 'Eligible Payment Retries',
    merchantIndustry: 'Fashion and lifestyle',
    topic: prefillTopic || 'Understanding payment failures and pending orders',
    contentType: 'FAQ' as EducationResource['contentType'],
  });

  React.useEffect(() => {
    if (prefillTopic) {
      setForm((prev) => ({ ...prev, topic: prefillTopic, contentType: 'FAQ' }));
      onClearPrefill();
    }
  }, [prefillTopic, onClearPrefill]);

  const active = resources.find((r) => r.id === selectedId) || resources[0] || null;

  const productFeatures = products.filter((p) => p.productName === form.productName);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const created = await apiRequest<EducationResource>('/api/education/generate', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await onRefreshState();
      setSelectedId(created.id);
      setEditingBody(null);
      onToast('success', 'Generated draft education resource. Review factual notes before approving.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdate = async (id: string, payload: Partial<Pick<EducationResource, 'body' | 'status'>>) => {
    try {
      await apiRequest(`/api/education/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await onRefreshState();
      setEditingBody(null);
      onToast('success', payload.status ? `Marked as ${payload.status}.` : 'Changes saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/education/${id}`, { method: 'DELETE' });
      await onRefreshState();
      onToast('info', 'Education resource deleted.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Merchant Education Centre"
        subtitle="Turn official Cashfree documentation into clear, accurate explainers, FAQs, troubleshooting guides, and tutorials with factual review."
      />

      <Card className="p-5">
        <h3 className="text-sm font-semibold text-[#160B2E] mb-3">Generate merchant education resource</h3>
        <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={form.productName}
            onChange={(e) => {
              const nextProd = e.target.value;
              const firstFeat = products.find((p) => p.productName === nextProd)?.featureName || '';
              setForm({ ...form, productName: nextProd, featureName: firstFeat });
            }}
            className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
          >
            <option>Hosted Checkout</option>
            <option>Payment Gateway</option>
            <option>Spark</option>
            <option>Agent-ready Hosted Checkout / WebMCP</option>
          </select>
          <select
            value={form.featureName}
            onChange={(e) => setForm({ ...form, featureName: e.target.value })}
            className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
          >
            {productFeatures.map((pf) => (
              <option key={pf.id} value={pf.featureName}>{pf.featureName}</option>
            ))}
          </select>
          <input
            value={form.merchantIndustry}
            onChange={(e) => setForm({ ...form, merchantIndustry: e.target.value })}
            placeholder="Merchant industry"
            className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
          />
          <select
            value={form.contentType}
            onChange={(e) => setForm({ ...form, contentType: e.target.value as EducationResource['contentType'] })}
            className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
          >
            {CONTENT_TYPES.map((ct) => <option key={ct} value={ct}>{ct}</option>)}
          </select>
          <PrimaryButton type="submit" disabled={generating}>
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{generating ? 'Generating...' : 'Generate Draft'}</span>
          </PrimaryButton>
          <input
            required
            value={form.topic}
            onChange={(e) => setForm({ ...form, topic: e.target.value })}
            placeholder="Topic or merchant question..."
            className="md:col-span-2 lg:col-span-5 px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
          />
        </form>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <Card className="xl:col-span-4 divide-y divide-[#EEF0F6] overflow-hidden">
          {resources.map((r) => (
            <button
              key={r.id}
              onClick={() => { setSelectedId(r.id); setEditingBody(null); }}
              className={`w-full text-left p-4 cursor-pointer transition-colors ${
                active?.id === r.id ? 'bg-[#F5F2FD]' : 'bg-white hover:bg-[#FAFBFD]'
              }`}
            >
              <div className="text-sm font-semibold text-[#160B2E] line-clamp-2">{r.title}</div>
              <div className="mt-1.5 text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                <span>{r.contentType}</span>
                <span aria-hidden="true">·</span>
                <span className={statusTextClass(r.status)}>{r.status}</span>
              </div>
              <div className="mt-0.5 text-[11.5px] text-[#7A7490] tabular-nums">
                {r.productName} · {formatDate(r.createdAt)}
              </div>
            </button>
          ))}
        </Card>

        {active && (
          <Card className="xl:col-span-8 p-6 space-y-5">
            <div className="pb-4 border-b border-[#EEF0F6] flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                  <span>{active.productName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{active.merchantIndustry}</span>
                  <span aria-hidden="true">·</span>
                  <span className={statusTextClass(active.status)}>{active.status}</span>
                </div>
                <h3 className="text-lg font-semibold text-[#160B2E] mt-1">{active.title}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {active.status !== 'Approved' && (
                  <PrimaryButton
                    onClick={() => handleUpdate(active.id, { status: 'Approved' })}
                    className="!py-1.5 !px-3 !text-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </PrimaryButton>
                )}
                <SecondaryButton
                  onClick={() =>
                    downloadTextFile(`${active.id}.md`, `# ${active.title}\n\n${active.body}`, 'text/markdown;charset=utf-8')
                  }
                  className="!py-1.5 !px-3 !text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </SecondaryButton>
                <button
                  onClick={() => handleDelete(active.id)}
                  className="p-1.5 text-[#7A7490] hover:text-[#B91C1C] cursor-pointer"
                  aria-label="Delete resource"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {editingBody !== null ? (
              <div className="space-y-3">
                <textarea
                  rows={12}
                  value={editingBody}
                  onChange={(e) => setEditingBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D8DBE8] rounded-lg"
                />
                <div className="flex gap-2">
                  <PrimaryButton onClick={() => handleUpdate(active.id, { body: editingBody })}>Save edits</PrimaryButton>
                  <SecondaryButton onClick={() => setEditingBody(null)}>Cancel</SecondaryButton>
                </div>
              </div>
            ) : (
              <div>
                <div className="whitespace-pre-wrap text-sm text-[#322947] leading-relaxed bg-[#FAFBFD] border border-[#EEF0F6] rounded-lg p-5">
                  {active.body}
                </div>
                <button
                  onClick={() => setEditingBody(active.body)}
                  className="mt-2 text-xs font-medium text-[#6933D3] hover:underline cursor-pointer"
                >
                  Edit content
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#EEF0F6]">
              <div>
                <h4 className="text-xs font-semibold text-[#160B2E] mb-1.5">Factual review checks</h4>
                <ul className="list-disc list-inside space-y-1 text-xs text-[#5A5470]">
                  {active.factualReviewNotes.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[#160B2E] mb-1.5">Source citations</h4>
                <ul className="space-y-1">
                  {active.sourceCitations.map((s, i) => (
                    <li key={i}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-[#6933D3] hover:underline inline-flex items-center gap-1"
                      >
                        <span>{s.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
