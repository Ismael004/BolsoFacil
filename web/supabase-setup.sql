-- Execute este script uma única vez no "SQL Editor" do seu projeto no Supabase (https://supabase.com)
-- O bucket de comprovantes ("bolsofacil-receipts") é criado automaticamente pelo servidor ao iniciar!

create table if not exists public.bolsofacil_state (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- Ativa Row Level Security (RLS) para que apenas o servidor (via service_role key) acesse os dados:
alter table public.bolsofacil_state enable row level security;
