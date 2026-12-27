import React, { useState } from 'react';
import { Check, ExternalLink, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { CalendarItem, CompetitorEntry, MarketingAsset } from '../types';
import { apiRequest, formatDate } from '../lib/utils';
import { Card, PrimaryButton, SecondaryButton, SectionHeader, statusTextClass, verificationTextClass } from './ui/Primitives';

const ASSET_TYPES: MarketingAsset['assetType'][] = [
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
];

export function MarketingWorkspace({
  assets,
  competitors,
  calendar,
  prefillBrief,
  onClearPrefill,
  onRefreshState,
  onToast,
}: {
  assets: MarketingAsset[];
  competitors: CompetitorEntry[];
  calendar: CalendarItem[];
  prefillBrief: string;
  onClearPrefill: () => void;
  onRefreshState: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [tab, setTab] = useState<'assets' | 'competitors' | 'calendar'>('assets');
  const [generating, setGenerating] = useState(false);
  const [form, setForm] = useState({
    campaignTitle: 'D2C Payment Status Hygiene',
    productName: 'Payment Gateway',
    targetAudience: 'D2C Fashion & Ecommerce Teams',
    assetType: 'Email campaign' as MarketingAsset['assetType'],
    brief: prefillBrief || 'Explain why verifying final payment status via Get Payments for Order API and webhooks avoids unpaid-order confusion.',
  });

  const [compForm, setCompForm] = useState({
    name: '',
    category: 'Payment Gateway',
    verifiedCapabilities: '',
    documentedGaps: '',
    pricingNotes: '',
    sourceUrl: '',
  });

  const [calForm, setCalForm] = useState({
    campaign: '',
    contentType: 'Email Campaign',
    targetMerchant: 'D2C Brands',
    owner: 'PMM Lead',
    publishDate: '2027-01-12',
  });

  React.useEffect(() => {
    if (prefillBrief) {
      setTab('assets');
      setForm((prev) => ({ ...prev, brief: prefillBrief, assetType: 'Email campaign' }));
      onClearPrefill();
    }
  }, [prefillBrief, onClearPrefill]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await apiRequest('/api/marketing/generate', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await onRefreshState();
      onToast('success', 'Draft marketing asset generated. Human approval required before sending.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveAsset = async (id: string) => {
    try {
      await apiRequest(`/api/marketing/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Approved' }),
      });
      await onRefreshState();
      onToast('success', 'Marketing asset approved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Approval failed');
    }
  };

  const handleDeleteAsset = async (id: string) => {
    try {
      await apiRequest(`/api/marketing/${id}`, { method: 'DELETE' });
      await onRefreshState();
      onToast('info', 'Asset deleted.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/competitors', {
        method: 'POST',
        body: JSON.stringify({ ...compForm, verificationStatus: compForm.sourceUrl ? 'Verified from official documentation' : 'Needs verification' }),
      });
      setCompForm({ name: '', category: 'Payment Gateway', verifiedCapabilities: '', documentedGaps: '', pricingNotes: '', sourceUrl: '' });
      await onRefreshState();
      onToast('success', 'Added competitor research entry.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save entry');
    }
  };

  const handleAddCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/calendar', {
        method: 'POST',
        body: JSON.stringify(calForm),
      });
      setCalForm({ campaign: '', contentType: 'Email Campaign', targetMerchant: 'D2C Brands', owner: 'PMM Lead', publishDate: '2027-01-12' });
      await onRefreshState();
      onToast('success', 'Added item to content calendar.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save item');
    }
  };

  const handleToggleCalApprove = async (item: CalendarItem) => {
    try {
      await apiRequest(`/api/calendar/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ approved: !item.approved, status: !item.approved ? 'Scheduled' : 'In Review' }),
      });
      await onRefreshState();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Product Marketing Workspace"
        subtitle="Generate positioning, campaigns, and sales enablement grounded in public Cashfree docs, maintain verified competitor notes, and manage the content calendar."
        action={
          <div className="flex items-center gap-1 p-1 bg-[#ECEEF5] rounded-lg">
            {([
              ['assets', 'Campaigns & Enablement'],
              ['competitors', 'Competitor Matrix'],
              ['calendar', 'Content Calendar'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                  tab === key ? 'bg-white text-[#160B2E] shadow-sm' : 'text-[#5A5470] hover:text-[#160B2E]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {tab === 'assets' && (
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-[#160B2E] mb-3">
              Generate positioning, campaign copy, or sales enablement asset
            </h3>
            <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                required
                value={form.campaignTitle}
                onChange={(e) => setForm({ ...form, campaignTitle: e.target.value })}
                placeholder="Campaign title"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <select
                value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })}
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                <option>Hosted Checkout</option>
                <option>Payment Gateway</option>
                <option>Spark</option>
                <option>Agent-ready Hosted Checkout / WebMCP</option>
              </select>
              <select
                value={form.assetType}
                onChange={(e) => setForm({ ...form, assetType: e.target.value as MarketingAsset['assetType'] })}
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                {ASSET_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
              <input
                required
                value={form.targetAudience}
                onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                placeholder="Target audience"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                required
                value={form.brief}
                onChange={(e) => setForm({ ...form, brief: e.target.value })}
                placeholder="Key pain point, angle, or message brief..."
                className="md:col-span-2 lg:col-span-3 px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <PrimaryButton type="submit" disabled={generating}>
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{generating ? 'Drafting...' : 'Generate Draft'}</span>
              </PrimaryButton>
            </form>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {assets.map((a) => (
              <Card key={a.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EEF0F6]">
                    <div>
                      <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                        <span>{a.assetType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{a.productName}</span>
                        <span aria-hidden="true">·</span>
                        <span className={statusTextClass(a.status)}>{a.status}</span>
                      </div>
                      <h4 className="text-[15px] font-semibold text-[#160B2E] mt-0.5">{a.campaignTitle}</h4>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {a.status !== 'Approved' && (
                        <SecondaryButton onClick={() => handleApproveAsset(a.id)} className="!py-1 !px-2.5 !text-xs">
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </SecondaryButton>
                      )}
                      <button
                        onClick={() => handleDeleteAsset(a.id)}
                        className="p-1.5 text-[#7A7490] hover:text-[#B91C1C] cursor-pointer"
                        aria-label="Delete asset"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 text-[13px] text-[#322947] whitespace-pre-wrap leading-relaxed">
                    {a.content}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#EEF0F6] text-xs text-[#7A7490] flex flex-wrap items-center justify-between gap-2">
                  <span>Target: {a.targetAudience}</span>
                  <span className="tabular-nums">{formatDate(a.createdAt)}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'competitors' && (
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-[#160B2E] mb-1">Add verified competitor evidence</h3>
            <p className="text-xs text-[#5A5470] mb-3">
              Enter only publicly verified facts and source URLs. Do not invent competitor features, pricing, or performance claims.
            </p>
            <form onSubmit={handleAddCompetitor} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                value={compForm.name}
                onChange={(e) => setCompForm({ ...compForm, name: e.target.value })}
                placeholder="Competitor name"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                value={compForm.category}
                onChange={(e) => setCompForm({ ...compForm, category: e.target.value })}
                placeholder="Category"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                value={compForm.sourceUrl}
                onChange={(e) => setCompForm({ ...compForm, sourceUrl: e.target.value })}
                placeholder="Public source URL"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                required
                value={compForm.verifiedCapabilities}
                onChange={(e) => setCompForm({ ...compForm, verifiedCapabilities: e.target.value })}
                placeholder="Verified capabilities (public docs only)"
                className="md:col-span-2 px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                value={compForm.pricingNotes}
                onChange={(e) => setCompForm({ ...compForm, pricingNotes: e.target.value })}
                placeholder="Public pricing notes (optional)"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                value={compForm.documentedGaps}
                onChange={(e) => setCompForm({ ...compForm, documentedGaps: e.target.value })}
                placeholder="Documented differences / notes"
                className="md:col-span-2 px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <PrimaryButton type="submit">
                <Plus className="w-4 h-4" />
                <span>Add Entry</span>
              </PrimaryButton>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[740px] text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7F0] bg-[#FAFBFD] text-xs font-medium text-[#5A5470]">
                    <th className="py-2.5 px-5">Competitor</th>
                    <th className="py-2.5 px-3">Verified capabilities</th>
                    <th className="py-2.5 px-3">Documented gaps / notes</th>
                    <th className="py-2.5 px-3">Pricing notes</th>
                    <th className="py-2.5 px-5">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F6]">
                  {competitors.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-5">
                        <div className="font-semibold text-[#160B2E]">{c.name}</div>
                        <div className="text-xs text-[#7A7490]">{c.category}</div>
                      </td>
                      <td className="py-3 px-3 text-[#322947] max-w-[260px]">{c.verifiedCapabilities}</td>
                      <td className="py-3 px-3 text-[#5A5470] max-w-[220px]">{c.documentedGaps}</td>
                      <td className="py-3 px-3 text-[#5A5470]">{c.pricingNotes}</td>
                      <td className="py-3 px-5">
                        <div className={`text-xs ${verificationTextClass(c.verificationStatus)}`}>
                          {c.verificationStatus}
                        </div>
                        {c.sourceUrl && (
                          <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-[#6933D3] inline-flex items-center gap-1 mt-0.5 hover:underline">
                            <span>Source</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-[#160B2E] mb-3">Add content calendar item</h3>
            <form onSubmit={handleAddCalendar} className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <input
                required
                value={calForm.campaign}
                onChange={(e) => setCalForm({ ...calForm, campaign: e.target.value })}
                placeholder="Campaign name"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                value={calForm.contentType}
                onChange={(e) => setCalForm({ ...calForm, contentType: e.target.value })}
                placeholder="Content type"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                value={calForm.targetMerchant}
                onChange={(e) => setCalForm({ ...calForm, targetMerchant: e.target.value })}
                placeholder="Target merchant"
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <input
                type="date"
                value={calForm.publishDate}
                onChange={(e) => setCalForm({ ...calForm, publishDate: e.target.value })}
                className="px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
              <PrimaryButton type="submit">Schedule</PrimaryButton>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[720px] text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7F0] bg-[#FAFBFD] text-xs font-medium text-[#5A5470]">
                    <th className="py-2.5 px-5">Campaign</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Target merchant</th>
                    <th className="py-2.5 px-3">Owner</th>
                    <th className="py-2.5 px-3">Publish date</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-5 text-right">Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F6]">
                  {calendar.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 px-5 font-medium text-[#160B2E]">{item.campaign}</td>
                      <td className="py-3 px-3 text-[#5A5470]">{item.contentType}</td>
                      <td className="py-3 px-3 text-[#5A5470]">{item.targetMerchant}</td>
                      <td className="py-3 px-3 text-[#5A5470]">{item.owner}</td>
                      <td className="py-3 px-3 tabular-nums text-[#160B2E]">{formatDate(item.publishDate)}</td>
                      <td className={`py-3 px-3 ${statusTextClass(item.status)}`}>{item.status}</td>
                      <td className="py-3 px-5 text-right">
                        <SecondaryButton
                          onClick={() => handleToggleCalApprove(item)}
                          className="!py-1 !px-2.5 !text-xs"
                        >
                          {item.approved ? 'Approved' : 'Approve'}
                        </SecondaryButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
