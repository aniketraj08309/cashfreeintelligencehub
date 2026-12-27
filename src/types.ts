export type NavSection =
  | 'overview'
  | 'problems'
  | 'checkout'
  | 'products'
  | 'solutions'
  | 'education'
  | 'marketing'
  | 'automation'
  | 'knowledge'
  | 'reports'
  | 'settings';

export type ProblemStatus =
  | 'New'
  | 'Investigating'
  | 'Solution identified'
  | 'Awaiting merchant information'
  | 'Resolved';

export type ProblemSeverity = 'High' | 'Medium' | 'Low';

export type MerchantSegment =
  | 'D2C and ecommerce'
  | 'Fashion and lifestyle'
  | 'Food and beverage'
  | 'Education'
  | 'SaaS'
  | 'Travel'
  | 'Subscription businesses'
  | 'Other';

export type ProblemCategory =
  | 'Payment failures'
  | 'Checkout abandonment'
  | 'Payment status issues'
  | 'Webhook issues'
  | 'Integration issues'
  | 'Payment performance'
  | 'Feature discovery'
  | 'Product understanding';

export type VerificationStatus =
  | 'Verified from official documentation'
  | 'Needs verification'
  | 'Internal assumption'
  | 'Simulated example';

export interface InvestigationResult {
  id: string;
  problemId: string;
  createdAt: string;
  provider: string;
  isDemoSeed?: boolean;
  classification: ProblemCategory;
  extractedDetails: string[];
  problemSummary: string;
  possibleCauses: Array<{
    cause: string;
    likelihoodNote: string;
    requiresCheck: string;
  }>;
  missingInformation: string[];
  evidence: Array<{
    documentId: string;
    title: string;
    sourceUrl: string;
    excerpt: string;
    verificationStatus: VerificationStatus;
  }>;
  relevantCapabilities: Array<{
    productName: string;
    featureName: string;
    whyRelevant: string;
    docUrl: string;
    limitations: string;
  }>;
  noVerifiedSolutionNote?: string;
  recommendedNextSteps: string[];
  merchantCommunication: string;
  internalTeamNotes: string[];
  troubleshootingChecklist: Array<{
    item: string;
    owner: 'Merchant Tech' | 'Cashfree Support' | 'CSM / PMM';
    done: boolean;
  }>;
}

export interface MerchantProblem {
  id: string;
  title: string;
  merchantName: string;
  merchantSegment: MerchantSegment;
  industry: string;
  category: ProblemCategory;
  severity: ProblemSeverity;
  status: ProblemStatus;
  description: string;
  paymentMethod?: string;
  transactionStatus?: string;
  frequency?: string;
  supportingInfo?: string;
  recommendedNextAction: string;
  internalNotes: Array<{ id: string; text: string; createdAt: string; author: string }>;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
  latestInvestigationId?: string;
}

export interface TransactionRecord {
  id: string;
  orderId: string;
  transactionId: string;
  timestamp: string;
  paymentMethod: 'UPI' | 'Credit Card' | 'Debit Card' | 'Net Banking' | 'Wallet' | 'Pay Later';
  amount: number;
  currency: 'INR';
  status: 'Success' | 'Pending' | 'Failure';
  failureReason: string;
  merchantSegment: MerchantSegment;
  source: 'sample' | 'csv' | 'sandbox';
}

export interface ProductFeature {
  id: string;
  productName: 'Hosted Checkout' | 'Payment Gateway' | 'Spark' | 'Agent-ready Hosted Checkout / WebMCP';
  featureName: string;
  category: string;
  description: string;
  merchantBenefit: string;
  targetAudience: string;
  relevantProblem: string;
  supportedUseCases: string[];
  limitations: string;
  documentationUrl: string;
  sourceDate: string;
  verificationStatus: VerificationStatus;
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  index: number;
  text: string;
  keywords: string[];
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  sourceUrl: string;
  productCategory: string;
  documentType: 'Official Doc' | 'Product Page' | 'Blog Article' | 'PDF Upload' | 'CSV Data' | 'Manual Entry';
  extractedContent: string;
  chunkCount: number;
  lastIndexedDate: string;
  verificationStatus: VerificationStatus;
  sourceVersion: string;
}

export interface SolutionMapping {
  id: string;
  problemId?: string;
  problemSummary: string;
  problemCategory: ProblemCategory;
  productName: string;
  featureName: string;
  whyRelevant: string;
  supportingDocTitle: string;
  supportingDocUrl: string;
  prerequisites: string[];
  recommendedAction: string;
  doesNotAddress: string;
  hasVerifiedCapability: boolean;
  verificationStatus: VerificationStatus;
  createdAt: string;
  isDemoData: boolean;
}

export interface EducationResource {
  id: string;
  title: string;
  productName: string;
  featureName: string;
  merchantIndustry: string;
  contentType:
    | 'Product explainer'
    | 'FAQ'
    | 'Integration guide'
    | 'Troubleshooting guide'
    | 'Merchant onboarding guide'
    | 'Feature announcement article'
    | 'Email explainer'
    | 'Short video script'
    | 'Step-by-step tutorial';
  body: string;
  sourceCitations: Array<{ title: string; url: string }>;
  factualReviewNotes: string[];
  status: 'Draft' | 'In Review' | 'Approved';
  createdAt: string;
  isDemoData: boolean;
}

export interface MarketingAsset {
  id: string;
  campaignTitle: string;
  assetType:
    | 'Positioning statement'
    | 'WhatsApp message'
    | 'Email campaign'
    | 'LinkedIn post'
    | 'Blog outline'
    | 'Landing-page copy'
    | 'Demo script'
    | 'Feature announcement'
    | 'Sales battlecard'
    | 'Objection-handling guide'
    | 'Product pitch'
    | 'Conversation guide';
  productName: string;
  targetAudience: string;
  content: string;
  status: 'Draft' | 'Needs Approval' | 'Approved';
  sourceRefs: string[];
  createdAt: string;
  isDemoData: boolean;
}

export interface CompetitorEntry {
  id: string;
  name: string;
  category: string;
  verifiedCapabilities: string;
  documentedGaps: string;
  pricingNotes: string;
  sourceUrl: string;
  verificationStatus: VerificationStatus;
  updatedAt: string;
}

export interface CalendarItem {
  id: string;
  campaign: string;
  contentType: string;
  targetMerchant: string;
  owner: string;
  publishDate: string;
  status: 'Planned' | 'Drafting' | 'In Review' | 'Scheduled' | 'Published';
  approved: boolean;
}

export interface AutomationWorkflow {
  id: 'wf-product-gtm' | 'wf-doc-enablement' | 'wf-launch-calendar';
  name: string;
  description: string;
  lastStatus: 'Ready' | 'Running' | 'Completed' | 'Failed';
  lastRunAt?: string;
  steps: string[];
}

export interface AutomationRun {
  id: string;
  workflowId: AutomationWorkflow['id'];
  workflowName: string;
  mode: 'demo' | 'builtin';
  status: 'Ready' | 'Running' | 'Completed' | 'Failed';
  inputSummary: string;
  outputPreview: Record<string, unknown>;
  requiresApproval: boolean;
  approved: boolean;
  startedAt: string;
  completedAt: string;
}

export interface ActivityLog {
  id: string;
  type: 'problem' | 'document' | 'investigation' | 'solution' | 'marketing' | 'education' | 'automation';
  message: string;
  actor: string;
  timestamp: string;
  isDemoData: boolean;
}

export interface CheckoutInsightReport {
  generatedAt: string;
  provider: string;
  whatChanged: string;
  highestFailureMethods: string[];
  topFailureReasons: string[];
  unusualPatterns: string[];
  merchantChecks: string[];
  relevantCapabilities: Array<{ name: string; reason: string; docUrl: string }>;
}

export interface WorkspaceState {
  workspaceName: string;
  aiProvider: 'gemini' | 'openai-fallback';
  demoMode: boolean;
  sandboxConnected: boolean;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  supabaseConfigured: boolean;
  resendConfigured: boolean;
  posthogConfigured: boolean;
  githubActionsConfigured: boolean;
  problems: MerchantProblem[];
  investigations: InvestigationResult[];
  transactions: TransactionRecord[];
  products: ProductFeature[];
  knowledgeDocuments: KnowledgeDocument[];
  solutionMappings: SolutionMapping[];
  educationResources: EducationResource[];
  marketingAssets: MarketingAsset[];
  competitors: CompetitorEntry[];
  contentCalendar: CalendarItem[];
  automationWorkflows: AutomationWorkflow[];
  automationRuns: AutomationRun[];
  activityLogs: ActivityLog[];
}
