import React, { useMemo, useState } from 'react';
import { ExternalLink, GitMerge, Search } from 'lucide-react';
import type { ProductFeature } from '../types';
import { formatDate } from '../lib/utils';
import { Card, SecondaryButton, SectionHeader, verificationTextClass } from './ui/Primitives';

const PRODUCT_GROUPS = [
  'All',
  'Hosted Checkout',
  'Payment Gateway',
  'Spark',
  'Agent-ready Hosted Checkout / WebMCP',
];

export function ProductIntelligence({
  products,
  onMapFeature,
}: {
  products: ProductFeature[];
  onMapFeature: (feature: ProductFeature) => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('All');
  const [activeId, setActiveId] = useState<string>(products[0]?.id || '');

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return products.filter((p) => {
      if (selectedGroup !== 'All' && p.productName !== selectedGroup) return false;
      if (!q) return true;
      return (
        p.featureName.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.relevantProblem.toLowerCase().includes(q)
      );
    });
  }, [products, query, selectedGroup]);

  const active = filtered.find((p) => p.id === activeId) || filtered[0] || null;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Cashfree Product Intelligence"
        subtitle="Searchable capability registry built strictly from publicly documented Cashfree products, limitations, and source verification indicators."
      />

      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7A7490] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search features, APIs, problems solved..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E7F0] rounded-lg"
          />
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-[#ECEEF5] rounded-lg">
          {PRODUCT_GROUPS.map((g) => (
            <button
              key={g}
              onClick={() => setSelectedGroup(g)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                selectedGroup === g
                  ? 'bg-white text-[#160B2E] shadow-sm'
                  : 'text-[#5A5470] hover:text-[#160B2E]'
              }`}
            >
              {g === 'Agent-ready Hosted Checkout / WebMCP' ? 'WebMCP Checkout' : g}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <Card className="xl:col-span-5 divide-y divide-[#EEF0F6] overflow-hidden">
          {filtered.map((f) => {
            const isSelected = active?.id === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setActiveId(f.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#F5F2FD]' : 'bg-white hover:bg-[#FAFBFD]'
                }`}
              >
                <div className="text-xs text-[#6933D3] font-medium">{f.productName}</div>
                <div className="text-sm font-semibold text-[#160B2E] mt-0.5">{f.featureName}</div>
                <div className="mt-1.5 text-xs flex flex-wrap items-center gap-1.5">
                  <span className={verificationTextClass(f.verificationStatus)}>
                    {f.verificationStatus}
                  </span>
                  <span aria-hidden="true" className="text-[#C5C8D6]">·</span>
                  <span className="text-[#7A7490]">{f.category}</span>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="p-8 text-center text-sm text-[#5A5470]">
              No matching product capabilities found.
            </div>
          )}
        </Card>

        {active && (
          <Card className="xl:col-span-7 p-6 space-y-5">
            <div className="pb-4 border-b border-[#EEF0F6] flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <div className="text-xs text-[#5A5470] flex flex-wrap items-center gap-1.5">
                  <span>{active.productName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{active.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Source {formatDate(active.sourceDate)}</span>
                </div>
                <h3 className="text-xl font-semibold text-[#160B2E] mt-1">{active.featureName}</h3>
                <div className={`text-xs mt-1 ${verificationTextClass(active.verificationStatus)}`}>
                  {active.verificationStatus}
                </div>
              </div>
              <SecondaryButton onClick={() => onMapFeature(active)} className="!py-1.5 !px-3 !text-xs">
                <GitMerge className="w-3.5 h-3.5" />
                <span>Connect to problem</span>
              </SecondaryButton>
            </div>

            <div className="space-y-4 text-sm text-[#322947]">
              <div>
                <h4 className="text-xs font-semibold text-[#5A5470] mb-1">Description</h4>
                <p className="leading-relaxed">{active.description}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-semibold text-[#5A5470] mb-1">Merchant benefit</h4>
                  <p className="leading-relaxed">{active.merchantBenefit}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-[#5A5470] mb-1">Target audience</h4>
                  <p className="leading-relaxed">{active.targetAudience}</p>
                </div>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[#5A5470] mb-1">Relevant merchant problem</h4>
                <p className="leading-relaxed">{active.relevantProblem}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[#5A5470] mb-1.5">Supported use cases</h4>
                <ul className="list-disc list-inside space-y-1">
                  {active.supportedUseCases.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3.5 bg-[#FAFBFD] border border-[#E5E7F0] rounded-lg">
                <h4 className="text-xs font-semibold text-[#160B2E] mb-1">Limitations & boundaries</h4>
                <p className="text-xs text-[#5A5470] leading-relaxed">{active.limitations}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EEF0F6] flex items-center justify-between gap-2">
              <a
                href={active.documentationUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-[#6933D3] hover:underline inline-flex items-center gap-1.5"
              >
                <span>Open supporting official documentation</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
