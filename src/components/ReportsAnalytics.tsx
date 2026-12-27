import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import type { WorkspaceState } from '../types';
import { downloadCsv } from '../lib/utils';
import { Card, PrimaryButton, SecondaryButton, SectionHeader } from './ui/Primitives';

export function ReportsAnalytics({
  state,
  onToast,
}: {
  state: WorkspaceState;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [dataScope, setDataScope] = useState<'all' | 'demo' | 'user'>('all');

  const problems = useMemo(() => {
    if (dataScope === 'demo') return state.problems.filter((p) => p.isDemoData);
    if (dataScope === 'user') return state.problems.filter((p) => !p.isDemoData);
    return state.problems;
  }, [state.problems, dataScope]);

  const txns = useMemo(() => {
    if (dataScope === 'demo') return state.transactions.filter((t) => t.source === 'sample');
    if (dataScope === 'user') return state.transactions.filter((t) => t.source !== 'sample');
    return state.transactions;
  }, [state.transactions, dataScope]);

  const problemsByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of problems) map.set(p.category, (map.get(p.category) || 0) + 1);
    return Array.from(map.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [problems]);

  const failureReasons = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of txns) {
      if (t.status === 'Failure' && t.failureReason) {
        map.set(t.failureReason, (map.get(t.failureReason) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [txns]);

  const capabilitiesCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of state.solutionMappings) {
      map.set(s.productName, (map.get(s.productName) || 0) + 1);
    }
    return Array.from(map.entries()).map(([product, count]) => ({ product, count }));
  }, [state.solutionMappings]);

  const mappedCount = state.solutionMappings.filter((s) => s.hasVerifiedCapability).length;
  const awaitingCount = problems.filter(
    (p) => p.status === 'New' || p.status === 'Investigating' || p.status === 'Awaiting merchant information'
  ).length;

  const handleExportCsv = () => {
    downloadCsv(
      'cashfree-intelligence-report.csv',
      ['Section', 'Metric', 'Value', 'Data Type'],
      [
        ['Problems', 'Total recorded', problems.length, dataScope],
        ['Problems', 'Awaiting investigation / info', awaitingCount, dataScope],
        ['Solutions', 'Mapped verified capabilities', mappedCount, 'Workspace'],
        ['Transactions', 'Total attempts', txns.length, dataScope],
        ['Transactions', 'Successful', txns.filter((t) => t.status === 'Success').length, dataScope],
        ['Transactions', 'Pending', txns.filter((t) => t.status === 'Pending').length, dataScope],
        ['Transactions', 'Failed', txns.filter((t) => t.status === 'Failure').length, dataScope],
        ['Education', 'Resources generated', state.educationResources.length, 'Workspace'],
        ['Marketing', 'Assets created', state.marketingAssets.length, 'Workspace'],
        ['Automation', 'Workflow runs recorded', state.automationRuns.length, 'Workspace'],
      ]
    );
    onToast('success', 'Exported summary report CSV.');
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Reports & Analytics"
        subtitle="Consolidated summary separating simulated demo records from newly added workspace records."
        action={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              value={dataScope}
              onChange={(e) => setDataScope(e.target.value as 'all' | 'demo' | 'user')}
              className="px-3 py-2 text-xs font-medium bg-white border border-[#E5E7F0] rounded-lg"
            >
              <option value="all">All records (Demo + User)</option>
              <option value="demo">Demo sample data only</option>
              <option value="user">User-submitted / CSV only</option>
            </select>
            <SecondaryButton onClick={handleExportCsv}>
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </SecondaryButton>
            <PrimaryButton onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              <span>Print / PDF</span>
            </PrimaryButton>
          </div>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card className="p-4">
          <div className="text-xs text-[#5A5470]">Problems recorded</div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums">{problems.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[#5A5470]">Awaiting action</div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums">{awaitingCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[#5A5470]">Mapped solutions</div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums">{mappedCount}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[#5A5470]">Education guides</div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums">{state.educationResources.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[#5A5470]">Marketing assets</div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums">{state.marketingAssets.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[#5A5470]">Automation runs</div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums">{state.automationRuns.length}</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <h3 className="text-[15px] font-semibold text-[#160B2E]">Most frequently recorded merchant problems</h3>
          <p className="text-xs text-[#5A5470] mb-3">Grouped by category ({dataScope === 'demo' ? 'Demo only' : dataScope === 'user' ? 'User only' : 'Demo + User'})</p>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={problemsByCat} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F6" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5A5470' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 11, fill: '#160B2E' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E7F0', fontSize: 12 }} />
                <Bar dataKey="count" fill="#6933D3" radius={[0, 6, 6, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-[15px] font-semibold text-[#160B2E]">Most common failure reasons</h3>
          <p className="text-xs text-[#5A5470] mb-3">Confirmed failures only — excludes Pending records</p>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={failureReasons} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F6" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5A5470' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="reason" width={150} tick={{ fontSize: 11, fill: '#160B2E' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E7F0', fontSize: 12 }} />
                <Bar dataKey="count" fill="#00ADA1" radius={[0, 6, 6, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <h3 className="text-[15px] font-semibold text-[#160B2E] mb-3">
          Product capabilities most frequently referenced
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {capabilitiesCount.map((c) => (
            <div key={c.product} className="p-4 border border-[#E5E7F0] rounded-lg bg-[#FAFBFD]">
              <div className="text-xs text-[#5A5470]">{c.product}</div>
              <div className="text-xl font-display font-semibold text-[#160B2E] tabular-nums mt-1">
                {c.count} mapping{c.count === 1 ? '' : 's'}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
