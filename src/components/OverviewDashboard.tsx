import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ExternalLink } from 'lucide-react';
import type { NavSection, WorkspaceState } from '../types';
import { formatDate } from '../lib/utils';
import {
  Card,
  PrimaryButton,
  SecondaryButton,
  severityTextClass,
  statusTextClass,
} from './ui/Primitives';

const CHART_COLORS = ['#6933D3', '#230152', '#00AD5B', '#00ADA1', '#8B5CF6'];

export function OverviewDashboard({
  state,
  onNavigate,
  onOpenProblem,
}: {
  state: WorkspaceState;
  onNavigate: (section: NavSection) => void;
  onOpenProblem: (problemId: string) => void;
}) {
  const stats = useMemo(() => {
    const investigating = state.problems.filter((p) => p.status === 'Investigating').length;
    const mapped = state.solutionMappings.filter((s) => s.hasVerifiedCapability).length;
    return [
      { label: 'Merchant problems', value: state.problems.length, note: 'Recorded in workspace' },
      { label: 'Under investigation', value: investigating, note: 'Awaiting verified checks' },
      { label: 'Solutions mapped', value: mapped, note: 'Doc-backed mappings' },
      { label: 'Knowledge indexed', value: state.knowledgeDocuments.length, note: 'Searchable references' },
      { label: 'Education resources', value: state.educationResources.length, note: 'FAQs & merchant guides' },
      { label: 'Marketing assets', value: state.marketingAssets.length, note: 'Drafts & approved copy' },
    ];
  }, [state]);

  const commonProblemData = useMemo(() => {
    const targetCategories = [
      'Payment failures',
      'Payment status issues',
      'Webhook issues',
      'Integration issues',
      'Checkout abandonment',
    ];
    return targetCategories.map((cat) => ({
      name: cat.replace('Payment status issues', 'Status mismatch').replace('Checkout abandonment', 'Abandonment'),
      fullName: cat,
      count: state.problems.filter((p) => p.category === cat).length,
    }));
  }, [state.problems]);

  const productMappingData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of state.solutionMappings) {
      counts.set(s.productName, (counts.get(s.productName) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([product, count]) => ({
      product: product.replace('Agent-ready Hosted Checkout / WebMCP', 'WebMCP Checkout'),
      count,
    }));
  }, [state.solutionMappings]);

  return (
    <div className="space-y-6">
      {/* Intro Banner */}
      <Card className="p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-[#6933D3]">
            Demo Data · Simulated merchant intelligence workspace
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#160B2E]">
            Understand merchant problems. Connect them to solutions. Drive product adoption.
          </h2>
          <p className="text-sm text-[#5A5470] leading-relaxed">
            Central hub linking merchant issues, grounded Cashfree documentation, checkout analytics, merchant education, and GTM workflows. Built from public documentation—not connected to internal Cashfree systems.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PrimaryButton onClick={() => onOpenProblem('prob-d2c-fashion-demo')}>
            <span>Open D2C Fashion Demo</span>
            <ArrowRight className="w-4 h-4" />
          </PrimaryButton>
          <SecondaryButton onClick={() => onNavigate('checkout')}>
            <span>Checkout Health</span>
          </SecondaryButton>
        </div>
      </Card>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {stats.map((item) => (
          <Card key={item.label} className="p-4">
            <div className="text-xs text-[#5A5470]">{item.label}</div>
            <div className="mt-2 text-2xl font-display font-semibold text-[#160B2E] tabular-nums">
              {item.value}
            </div>
            <div className="mt-1 text-[11.5px] text-[#7A7490]">{item.note}</div>
          </Card>
        ))}
      </div>

      {/* Main Content Grid: Problems Table + Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <Card className="xl:col-span-2 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E5E7F0] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-[16px] font-semibold text-[#160B2E]">Recent merchant problems</h3>
              <p className="text-xs text-[#5A5470] mt-0.5">
                Demo data · Click any row to inspect investigation and cited sources
              </p>
            </div>
            <button
              onClick={() => onNavigate('problems')}
              className="text-xs font-medium text-[#6933D3] hover:text-[#5824BF] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E5E7F0] bg-[#FAFBFD] text-xs font-medium text-[#5A5470]">
                  <th className="py-2.5 px-5">Problem</th>
                  <th className="py-2.5 px-3">Segment</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-5">Next action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F6] text-[13px]">
                {state.problems.slice(0, 5).map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => onOpenProblem(p.id)}
                    className="hover:bg-[#F7F8FC] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-5 max-w-[240px]">
                      <div className="font-medium text-[#160B2E] line-clamp-1">{p.title}</div>
                      <div className="text-xs text-[#7A7490] mt-0.5">{p.merchantName}</div>
                    </td>
                    <td className="py-3 px-3 text-[#5A5470] whitespace-nowrap">{p.merchantSegment}</td>
                    <td className="py-3 px-3 text-[#5A5470] whitespace-nowrap">{p.category}</td>
                    <td className={`py-3 px-3 whitespace-nowrap ${severityTextClass(p.severity)}`}>
                      {p.severity}
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap ${statusTextClass(p.status)}`}>
                      {p.status}
                    </td>
                    <td className="py-3 px-5 text-[#5A5470] max-w-[200px]">
                      <span className="line-clamp-1">{p.recommendedNextAction}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Common payment problems chart */}
        <Card className="p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-[16px] font-semibold text-[#160B2E]">Common payment problems</h3>
            <p className="text-xs text-[#5A5470] mt-0.5">
              Distribution of recorded demo issues by category
            </p>
          </div>
          <div className="h-[240px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={commonProblemData} margin={{ top: 8, right: 8, left: -24, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F6" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#5A5470' }}
                  axisLine={{ stroke: '#E5E7F0' }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#5A5470' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F7F8FC' }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E5E7F0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={38}>
                  {commonProblemData.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom 3-column row: Capability Mapping, Activity, Automation Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-[16px] font-semibold text-[#160B2E]">Product capability mapping</h3>
              <p className="text-xs text-[#5A5470] mt-0.5">Associated solutions by product area</p>
            </div>
            <button
              onClick={() => onNavigate('solutions')}
              className="text-xs font-medium text-[#6933D3] hover:text-[#5824BF] cursor-pointer whitespace-nowrap shrink-0"
            >
              Explore
            </button>
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productMappingData} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F6" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5A5470' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="product" width={112} tick={{ fontSize: 11, fill: '#160B2E' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E7F0', fontSize: 12 }} />
                <Bar dataKey="count" fill="#6933D3" radius={[0, 6, 6, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-[16px] font-semibold text-[#160B2E]">Recent activity</h3>
              <p className="text-xs text-[#5A5470] mt-0.5">Latest investigations, docs, and assets</p>
            </div>
          </div>
          <ul className="divide-y divide-[#EEF0F6]">
            {state.activityLogs.slice(0, 5).map((log) => (
              <li key={log.id} className="py-2.5 text-[13px]">
                <p className="text-[#160B2E] leading-snug">{log.message}</p>
                <div className="mt-1 text-xs text-[#7A7490] flex items-center gap-1.5">
                  <span>{log.actor}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDate(log.timestamp)}</span>
                  {log.isDemoData && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Demo</span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-[16px] font-semibold text-[#160B2E]">Automation status</h3>
              <p className="text-xs text-[#5A5470] mt-0.5">
                Built-in AI workflows active
              </p>
            </div>
            <button
              onClick={() => onNavigate('automation')}
              className="text-xs font-medium text-[#6933D3] hover:text-[#5824BF] cursor-pointer whitespace-nowrap shrink-0"
            >
              Open
            </button>
          </div>
          <ul className="divide-y divide-[#EEF0F6] flex-1">
            {state.automationWorkflows.map((wf) => (
              <li key={wf.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium text-[#160B2E] truncate">
                    {wf.name}
                  </span>
                  <span className={`text-xs shrink-0 ${statusTextClass(wf.lastStatus)}`}>
                    {wf.lastStatus}
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#7A7490] flex items-center gap-1.5">
                  <span>Built-in AI</span>
                  {wf.lastRunAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Last run {formatDate(wf.lastRunAt)}</span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <a
            href="https://www.cashfree.com/docs/"
            target="_blank"
            rel="noreferrer"
            className="mt-3 pt-3 border-t border-[#EEF0F6] inline-flex items-center gap-1.5 text-xs font-medium text-[#5A5470] hover:text-[#6933D3]"
          >
            <span>Cashfree official developer docs</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </Card>
      </div>
    </div>
  );
}
