import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { NavSection, ProductFeature, WorkspaceState } from './types';
import { apiRequest } from './lib/utils';
import { Layout } from './components/Layout';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ProblemExplorer } from './components/ProblemExplorer';
import { CheckoutHealth } from './components/CheckoutHealth';
import { ProductIntelligence } from './components/ProductIntelligence';
import { SolutionMappingView } from './components/SolutionMappingView';
import { EducationCentre } from './components/EducationCentre';
import { MarketingWorkspace } from './components/MarketingWorkspace';
import { AutomationCentre } from './components/AutomationCentre';
import { KnowledgeBase } from './components/KnowledgeBase';
import { ReportsAnalytics } from './components/ReportsAnalytics';
import { SettingsView } from './components/SettingsView';
import { SecondaryButton, ToastBanner } from './components/ui/Primitives';

export default function App() {
  const [active, setActive] = useState<NavSection>('overview');
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Cross-module navigation state
  const [selectedProblemId, setSelectedProblemId] = useState<string | null>('prob-d2c-fashion-demo');
  const [newProblemSignal, setNewProblemSignal] = useState(0);
  const [prefillFeature, setPrefillFeature] = useState<ProductFeature | null>(null);
  const [prefillEduTopic, setPrefillEduTopic] = useState('');
  const [prefillMktBrief, setPrefillMktBrief] = useState('');

  const showToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadState = useCallback(async () => {
    try {
      const data = await apiRequest<WorkspaceState>('/api/state');
      setState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleOpenProblem = (problemId: string) => {
    setSelectedProblemId(problemId);
    setActive('problems');
  };

  const handleNewProblem = () => {
    setActive('problems');
    setNewProblemSignal((n) => n + 1);
  };

  const handleMapFeature = (feature: ProductFeature) => {
    setPrefillFeature(feature);
    setActive('solutions');
  };

  const handleGoToEducation = (topic: string) => {
    setPrefillEduTopic(topic);
    setActive('education');
  };

  const handleGoToMarketing = (brief: string) => {
    setPrefillMktBrief(brief);
    setActive('marketing');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F8FC] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-[#5A5470]">
          <Loader2 className="w-4 h-4 animate-spin text-[#6933D3]" />
          <span>Loading Cashfree Merchant Intelligence Hub...</span>
        </div>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="min-h-screen bg-[#F7F8FC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5E7F0] rounded-xl p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold text-[#160B2E]">Workspace could not load</h1>
          <p className="text-sm text-[#5A5470]">{error || 'Unknown error occurred.'}</p>
          <SecondaryButton onClick={() => { setLoading(true); loadState(); }}>
            Retry
          </SecondaryButton>
        </div>
      </div>
    );
  }

  return (
    <Layout
      active={active}
      onSelect={setActive}
      onNewProblem={handleNewProblem}
      demoMode={state.demoMode}
    >
      {active === 'overview' && (
        <OverviewDashboard
          state={state}
          onNavigate={setActive}
          onOpenProblem={handleOpenProblem}
        />
      )}
      {active === 'problems' && (
        <ProblemExplorer
          problems={state.problems}
          investigations={state.investigations}
          selectedProblemId={selectedProblemId}
          openNewFormSignal={newProblemSignal}
          onSelectProblem={setSelectedProblemId}
          onRefreshState={loadState}
          onToast={showToast}
          onGoToEducation={handleGoToEducation}
          onGoToMarketing={handleGoToMarketing}
        />
      )}
      {active === 'checkout' && (
        <CheckoutHealth
          transactions={state.transactions}
          onRefreshState={loadState}
          onToast={showToast}
        />
      )}
      {active === 'products' && (
        <ProductIntelligence
          products={state.products}
          onMapFeature={handleMapFeature}
        />
      )}
      {active === 'solutions' && (
        <SolutionMappingView
          mappings={state.solutionMappings}
          prefillFeature={prefillFeature}
          onClearPrefill={() => setPrefillFeature(null)}
          onRefreshState={loadState}
          onToast={showToast}
        />
      )}
      {active === 'education' && (
        <EducationCentre
          resources={state.educationResources}
          products={state.products}
          prefillTopic={prefillEduTopic}
          onClearPrefill={() => setPrefillEduTopic('')}
          onRefreshState={loadState}
          onToast={showToast}
        />
      )}
      {active === 'marketing' && (
        <MarketingWorkspace
          assets={state.marketingAssets}
          competitors={state.competitors}
          calendar={state.contentCalendar}
          prefillBrief={prefillMktBrief}
          onClearPrefill={() => setPrefillMktBrief('')}
          onRefreshState={loadState}
          onToast={showToast}
        />
      )}
      {active === 'automation' && (
        <AutomationCentre
          workflows={state.automationWorkflows}
          runs={state.automationRuns}
          githubActionsConfigured={state.githubActionsConfigured}
          onRefreshState={loadState}
          onToast={showToast}
        />
      )}
      {active === 'knowledge' && (
        <KnowledgeBase
          documents={state.knowledgeDocuments}
          onRefreshState={loadState}
          onToast={showToast}
        />
      )}
      {active === 'reports' && (
        <ReportsAnalytics state={state} onToast={showToast} />
      )}
      {active === 'settings' && (
        <SettingsView
          state={state}
          onRefreshState={loadState}
          onToast={showToast}
        />
      )}

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </Layout>
  );
}
