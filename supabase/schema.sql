-- Cashfree Merchant Intelligence Hub — Production Supabase PostgreSQL Schema
-- Note: Enable pgvector extension in Supabase Dashboard -> Database -> Extensions
create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- 1. users
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  role text not null default 'pmm' check (role in ('admin', 'pmm', 'sales', 'support', 'csm', 'viewer')),
  created_at timestamptz not null default now()
);

-- 2. merchant_profiles
create table if not exists public.merchant_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete set null,
  business_name text not null,
  segment text not null,
  industry text not null,
  is_demo_data boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. merchant_problems
create table if not exists public.merchant_problems (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete set null,
  merchant_profile_id uuid references public.merchant_profiles(id) on delete set null,
  title text not null,
  merchant_name text not null,
  merchant_segment text not null,
  industry text not null,
  category text not null,
  severity text not null check (severity in ('High', 'Medium', 'Low')),
  status text not null default 'New' check (status in ('New', 'Investigating', 'Solution identified', 'Awaiting merchant information', 'Resolved')),
  description text not null,
  payment_method text,
  transaction_status text,
  frequency text,
  supporting_info text,
  recommended_next_action text,
  internal_notes jsonb not null default '[]'::jsonb,
  is_demo_data boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. problem_investigations
create table if not exists public.problem_investigations (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.merchant_problems(id) on delete cascade,
  provider text not null,
  classification text not null,
  problem_summary text not null,
  possible_causes jsonb not null default '[]'::jsonb,
  missing_information jsonb not null default '[]'::jsonb,
  evidence jsonb not null default '[]'::jsonb,
  relevant_capabilities jsonb not null default '[]'::jsonb,
  recommended_next_steps jsonb not null default '[]'::jsonb,
  merchant_communication text not null,
  internal_team_notes jsonb not null default '[]'::jsonb,
  troubleshooting_checklist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 5. transactions (Synthetic / Sandbox only — never store PAN/CVV/OTP/PIN)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete set null,
  order_id text not null,
  transaction_id text not null,
  occurred_at timestamptz not null,
  payment_method text not null,
  amount numeric(12, 2) not null,
  currency text not null default 'INR',
  status text not null check (status in ('Success', 'Pending', 'Failure')),
  failure_reason text,
  merchant_segment text not null,
  source text not null default 'sample' check (source in ('sample', 'csv', 'sandbox')),
  created_at timestamptz not null default now()
);

-- 6. products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  category text not null,
  summary text not null,
  official_docs_url text not null,
  created_at timestamptz not null default now()
);

-- 7. product_features
create table if not exists public.product_features (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  product_name text not null,
  feature_name text not null,
  category text not null,
  description text not null,
  merchant_benefit text not null,
  target_audience text not null,
  relevant_problem text not null,
  supported_use_cases jsonb not null default '[]'::jsonb,
  limitations text not null,
  documentation_url text not null,
  source_date date not null,
  verification_status text not null check (verification_status in ('Verified from official documentation', 'Needs verification', 'Internal assumption', 'Simulated example')),
  created_at timestamptz not null default now()
);

-- 8. knowledge_documents
create table if not exists public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete set null,
  title text not null,
  source_url text not null,
  product_category text not null,
  document_type text not null,
  extracted_content text not null,
  verification_status text not null,
  source_version text not null default 'v1.0',
  last_indexed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 9. knowledge_chunks (pgvector semantic search)
create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  embedding vector(768),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 10. solution_mappings
create table if not exists public.solution_mappings (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid references public.merchant_problems(id) on delete set null,
  feature_id uuid references public.product_features(id) on delete set null,
  problem_summary text not null,
  problem_category text not null,
  product_name text not null,
  feature_name text not null,
  why_relevant text not null,
  supporting_doc_url text not null,
  prerequisites jsonb not null default '[]'::jsonb,
  recommended_action text not null,
  does_not_address text not null,
  has_verified_capability boolean not null default true,
  verification_status text not null,
  is_demo_data boolean not null default true,
  created_at timestamptz not null default now()
);

-- 11. education_resources
create table if not exists public.education_resources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete set null,
  title text not null,
  product_name text not null,
  feature_name text not null,
  merchant_industry text not null,
  content_type text not null,
  body text not null,
  source_citations jsonb not null default '[]'::jsonb,
  factual_review_notes jsonb not null default '[]'::jsonb,
  status text not null default 'Draft' check (status in ('Draft', 'In Review', 'Approved')),
  is_demo_data boolean not null default true,
  created_at timestamptz not null default now()
);

-- 12. marketing_campaigns
create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete set null,
  name text not null,
  product_name text not null,
  target_segment text not null,
  positioning_statement text not null,
  value_proposition text not null,
  status text not null default 'Draft',
  created_at timestamptz not null default now()
);

-- 13. marketing_assets
create table if not exists public.marketing_assets (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.marketing_campaigns(id) on delete set null,
  campaign_title text not null,
  asset_type text not null,
  product_name text not null,
  target_audience text not null,
  content text not null,
  source_refs jsonb not null default '[]'::jsonb,
  status text not null default 'Needs Approval' check (status in ('Draft', 'Needs Approval', 'Approved')),
  is_demo_data boolean not null default true,
  created_at timestamptz not null default now()
);

-- 14. content_calendar
create table if not exists public.content_calendar (
  id uuid primary key default gen_random_uuid(),
  campaign text not null,
  content_type text not null,
  target_merchant text not null,
  owner text not null,
  publish_date date not null,
  status text not null default 'Planned',
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

-- 15. automation_workflows
create table if not exists public.automation_workflows (
  id text primary key,
  name text not null,
  description text not null,
  webhook_env_key text not null,
  last_status text not null default 'Ready',
  last_run_at timestamptz
);

-- 16. automation_runs
create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  workflow_id text not null references public.automation_workflows(id) on delete cascade,
  mode text not null check (mode in ('demo', 'builtin')),
  status text not null check (status in ('Ready', 'Running', 'Completed', 'Failed')),
  input_summary text not null,
  output_payload jsonb not null default '{}'::jsonb,
  requires_approval boolean not null default true,
  approved boolean not null default false,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 17. activity_logs
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  event_type text not null,
  message text not null,
  is_demo_data boolean not null default true,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_problems_status on public.merchant_problems(status);
create index if not exists idx_problems_category on public.merchant_problems(category);
create index if not exists idx_transactions_occurred_at on public.transactions(occurred_at desc);
create index if not exists idx_transactions_status on public.transactions(status);
create index if not exists idx_chunks_document on public.knowledge_chunks(document_id);
create index if not exists idx_chunks_embedding on public.knowledge_chunks using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- Row Level Security (RLS)
alter table public.users enable row level security;
alter table public.merchant_profiles enable row level security;
alter table public.merchant_problems enable row level security;
alter table public.problem_investigations enable row level security;
alter table public.transactions enable row level security;
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.solution_mappings enable row level security;
alter table public.education_resources enable row level security;
alter table public.marketing_campaigns enable row level security;
alter table public.marketing_assets enable row level security;
alter table public.content_calendar enable row level security;
alter table public.automation_runs enable row level security;
alter table public.activity_logs enable row level security;

create policy "users_read_own" on public.users for select using (auth.uid() = id);
create policy "problems_read_own_or_demo" on public.merchant_problems for select using (owner_id = auth.uid() or is_demo_data = true);
create policy "problems_write_own" on public.merchant_problems for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "transactions_read_own_or_sample" on public.transactions for select using (owner_id = auth.uid() or source = 'sample');
create policy "knowledge_docs_read_all_authenticated" on public.knowledge_documents for select using (auth.role() = 'authenticated');
create policy "knowledge_chunks_read_all_authenticated" on public.knowledge_chunks for select using (auth.role() = 'authenticated');

-- Explicit grants for server-side service_role access (prevents 42501 on newer Supabase projects)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
