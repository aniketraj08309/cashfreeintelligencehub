import React, { useState } from 'react';
import { ExternalLink, Plus, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import type { KnowledgeDocument, VerificationStatus } from '../types';
import { apiRequest, formatDate } from '../lib/utils';
import { Card, PrimaryButton, SecondaryButton, SectionHeader, verificationTextClass } from './ui/Primitives';

interface SearchResult {
  document: KnowledgeDocument;
  excerpt: string;
  score: number;
}

export function KnowledgeBase({
  documents,
  onRefreshState,
  onToast,
}: {
  documents: KnowledgeDocument[];
  onRefreshState: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    sourceUrl: 'https://www.cashfree.com/docs/',
    productCategory: 'Payment Gateway',
    documentType: 'Official Doc' as KnowledgeDocument['documentType'],
    extractedContent: '',
    verificationStatus: 'Verified from official documentation' as VerificationStatus,
    sourceVersion: 'v1.0',
  });

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await apiRequest<{ results: SearchResult[] }>(
        `/api/knowledge/search?q=${encodeURIComponent(searchQuery)}`
      );
      setSearchResults(res.results);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Search failed');
    }
  };

  const handleFileLoad = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onToast('error', 'Upload limit is 2 MB.');
      return;
    }
    const text = await file.text();
    setForm((prev) => ({
      ...prev,
      title: prev.title || file.name.replace(/\.[^.]+$/, ''),
      documentType: file.name.endsWith('.csv') ? 'CSV Data' : 'PDF Upload',
      extractedContent: text.slice(0, 20000),
    }));
    onToast('info', `Loaded text preview from ${file.name}.`);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/knowledge', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await onRefreshState();
      setShowAdd(false);
      setForm({
        title: '',
        sourceUrl: 'https://www.cashfree.com/docs/',
        productCategory: 'Payment Gateway',
        documentType: 'Official Doc',
        extractedContent: '',
        verificationStatus: 'Verified from official documentation',
        sourceVersion: 'v1.0',
      });
      onToast('success', 'Document chunked and indexed into the Knowledge Base.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Indexing failed');
    }
  };

  const handleReindex = async (id: string) => {
    try {
      await apiRequest(`/api/knowledge/${id}/reindex`, { method: 'POST' });
      await onRefreshState();
      onToast('success', 'Knowledge Base chunks re-indexed.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Re-index failed');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/knowledge/${id}`, { method: 'DELETE' });
      await onRefreshState();
      onToast('info', 'Document removed from index.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Knowledge Base & Context Engine"
        subtitle="Shared documentation index powering RAG retrieval across Problem Explorer, Solution Mapping, Education, Marketing, and Automation workflows."
        action={
          <PrimaryButton onClick={() => setShowAdd((s) => !s)}>
            <Plus className="w-4 h-4" />
            <span>{showAdd ? 'Close Form' : 'Add Source'}</span>
          </PrimaryButton>
        }
      />

      {/* Retrieval Tester */}
      <Card className="p-5">
        <h3 className="text-sm font-semibold text-[#160B2E] mb-2">Test RAG retrieval</h3>
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#7A7490] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g., pending UPI payment status webhook HMAC signature"
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
            />
          </div>
          <PrimaryButton type="submit">Retrieve Passages</PrimaryButton>
          {searchResults && (
            <SecondaryButton onClick={() => { setSearchResults(null); setSearchQuery(''); }}>
              Clear
            </SecondaryButton>
          )}
        </form>

        {searchResults && (
          <div className="mt-4 pt-4 border-t border-[#EEF0F6] space-y-2.5">
            <div className="text-xs text-[#5A5470]">
              Retrieved {searchResults.length} matching chunk{searchResults.length === 1 ? '' : 's'}
            </div>
            {searchResults.length === 0 ? (
              <p className="text-sm text-[#5A5470]">No indexed documentation matched this query.</p>
            ) : (
              searchResults.map((r) => (
                <div key={r.document.id} className="p-3.5 bg-[#FAFBFD] border border-[#E5E7F0] rounded-lg">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#160B2E]">{r.document.title}</span>
                    <span className={`text-xs ${verificationTextClass(r.document.verificationStatus)}`}>
                      {r.document.verificationStatus}
                    </span>
                  </div>
                  <p className="text-xs text-[#322947] mt-1 leading-relaxed">{r.excerpt}</p>
                </div>
              ))
            )}
          </div>
        )}
      </Card>

      {showAdd && (
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-semibold text-[#160B2E]">Index New Knowledge Source</h3>
            <label className="text-xs font-medium text-[#6933D3] inline-flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Load .txt / .md / .csv</span>
              <input type="file" accept=".txt,.md,.csv" onChange={handleFileLoad} className="hidden" />
            </label>
          </div>
          <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Source URL</label>
              <input
                value={form.sourceUrl}
                onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Product category</label>
              <input
                required
                value={form.productCategory}
                onChange={(e) => setForm({ ...form, productCategory: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Document type</label>
              <select
                value={form.documentType}
                onChange={(e) => setForm({ ...form, documentType: e.target.value as KnowledgeDocument['documentType'] })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                <option>Official Doc</option>
                <option>Product Page</option>
                <option>Blog Article</option>
                <option>PDF Upload</option>
                <option>CSV Data</option>
                <option>Manual Entry</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Verification status</label>
              <select
                value={form.verificationStatus}
                onChange={(e) => setForm({ ...form, verificationStatus: e.target.value as VerificationStatus })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg bg-white"
              >
                <option>Verified from official documentation</option>
                <option>Needs verification</option>
                <option>Internal assumption</option>
                <option>Simulated example</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Source version</label>
              <input
                value={form.sourceVersion}
                onChange={(e) => setForm({ ...form, sourceVersion: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#160B2E] mb-1">Extracted content *</label>
              <textarea
                required
                rows={4}
                value={form.extractedContent}
                onChange={(e) => setForm({ ...form, extractedContent: e.target.value })}
                placeholder="Paste verified documentation text, release note, or runbook content..."
                className="w-full px-3 py-2 text-sm border border-[#D8DBE8] rounded-lg"
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2">
              <SecondaryButton onClick={() => setShowAdd(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit">Chunk & Index Document</PrimaryButton>
            </div>
          </form>
        </Card>
      )}

      {/* Documents table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px] text-[13px]">
            <thead>
              <tr className="border-b border-[#E5E7F0] bg-[#FAFBFD] text-xs font-medium text-[#5A5470]">
                <th className="py-2.5 px-5">Document</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Chunks</th>
                <th className="py-2.5 px-3">Verification</th>
                <th className="py-2.5 px-3">Indexed</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F6]">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-[#FAFBFD]">
                  <td className="py-3 px-5 max-w-[300px]">
                    <div className="font-medium text-[#160B2E]">{doc.title}</div>
                    {doc.sourceUrl && (
                      <a
                        href={doc.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-[#6933D3] hover:underline inline-flex items-center gap-1 mt-0.5"
                      >
                        <span className="truncate max-w-[240px]">{doc.sourceUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                  </td>
                  <td className="py-3 px-3 text-[#5A5470] whitespace-nowrap">{doc.productCategory}</td>
                  <td className="py-3 px-3 text-[#5A5470] whitespace-nowrap">{doc.documentType}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-[#160B2E]">{doc.chunkCount}</td>
                  <td className={`py-3 px-3 whitespace-nowrap text-xs ${verificationTextClass(doc.verificationStatus)}`}>
                    {doc.verificationStatus}
                  </td>
                  <td className="py-3 px-3 text-[#5A5470] tabular-nums whitespace-nowrap">{formatDate(doc.lastIndexedDate)}</td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <button
                      onClick={() => handleReindex(doc.id)}
                      className="p-1.5 text-[#5A5470] hover:text-[#6933D3] rounded cursor-pointer"
                      aria-label={`Re-index ${doc.title}`}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(doc.id)}
                      className="p-1.5 text-[#5A5470] hover:text-[#B91C1C] rounded cursor-pointer ml-1"
                      aria-label={`Delete ${doc.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
