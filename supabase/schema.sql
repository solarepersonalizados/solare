-- =====================================================================
--  SOLARE PERSONALIZADOS — Banco de dados (Supabase / PostgreSQL)
--  Cole TUDO no SQL Editor do Supabase e clique em RUN (uma vez só).
--
--  Modelo multitenant:
--   • tenants        = cada empresa/conta criada pelo admin
--   • profiles       = usuários (ligados a uma empresa) + o admin da plataforma
--   • demais tabelas = dados da empresa, isolados por tenant_id via RLS
--
--  O admin da plataforma (role = 'platform_admin') NÃO tem tenant_id,
--  por isso as regras (RLS) não deixam ele ler clientes, orçamentos etc.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- EMPRESAS (tenants)
-- ---------------------------------------------------------------------
create table if not exists public.tenants (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- PERFIS DE USUÁRIO
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  tenant_id   uuid references public.tenants(id) on delete cascade,
  nome        text,
  email       text,
  role        text not null default 'owner' check (role in ('platform_admin','owner')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- FUNÇÕES AUXILIARES (usadas nas regras de segurança)
-- ---------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'platform_admin');
$$;

-- Empresa do usuário logado (só retorna se a empresa estiver ATIVA)
create or replace function public.my_tenant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select p.tenant_id
    from public.profiles p
    join public.tenants t on t.id = p.tenant_id
   where p.id = auth.uid() and t.ativo = true;
$$;

-- ---------------------------------------------------------------------
-- CONFIGURAÇÕES DA EMPRESA (taxa do cartão, parcelas, % do sinal)
-- ---------------------------------------------------------------------
create table if not exists public.configuracoes (
  tenant_id         uuid primary key default public.my_tenant_id()
                    references public.tenants(id) on delete cascade,
  taxa_cartao       numeric(6,2) not null default 18,
  max_parcelas      int          not null default 12,
  sinal_percentual  numeric(6,2) not null default 50,
  updated_at        timestamptz  not null default now()
);

-- cria configuração padrão sempre que uma empresa nova é criada
create or replace function public.criar_config_tenant()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.configuracoes (tenant_id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists trg_tenant_config on public.tenants;
create trigger trg_tenant_config after insert on public.tenants
  for each row execute function public.criar_config_tenant();

-- ---------------------------------------------------------------------
-- CLIENTES
-- ---------------------------------------------------------------------
create table if not exists public.clientes (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default public.my_tenant_id() references public.tenants(id) on delete cascade,
  nome         text not null,
  telefone     text,
  email        text,
  documento    text,
  endereco     text,
  observacoes  text,
  created_at   timestamptz not null default now()
);
create index if not exists idx_clientes_tenant on public.clientes(tenant_id);

-- ---------------------------------------------------------------------
-- ITENS / PROCESSOS COM PREÇO POR UNIDADE (folha, laminação, impressão...)
-- ---------------------------------------------------------------------
create table if not exists public.insumos (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null default public.my_tenant_id() references public.tenants(id) on delete cascade,
  nome            text not null,
  unidade         text not null default 'un',
  valor_unitario  numeric(12,2) not null default 0,
  ativo           boolean not null default true,
  created_at      timestamptz not null default now()
);
create index if not exists idx_insumos_tenant on public.insumos(tenant_id);

-- ---------------------------------------------------------------------
-- PRODUTOS (modelos prontos: "Caixinha" = 2 folhas + 1 laminação)
--   componentes = [{ "insumo_id": "...", "qtd": 2 }, ...]
-- ---------------------------------------------------------------------
create table if not exists public.produtos (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default public.my_tenant_id() references public.tenants(id) on delete cascade,
  nome         text not null,
  descricao    text,
  componentes  jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists idx_produtos_tenant on public.produtos(tenant_id);

-- ---------------------------------------------------------------------
-- ORÇAMENTOS / VENDAS
--   itens = snapshot dos itens com preços do momento do orçamento
--   status: orcamento → aprovado (venda fechada) → entregue | cancelado
-- ---------------------------------------------------------------------
create table if not exists public.orcamentos (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null default public.my_tenant_id() references public.tenants(id) on delete cascade,
  numero            int,
  cliente_id        uuid references public.clientes(id) on delete set null,
  descricao         text,
  itens             jsonb not null default '[]'::jsonb,
  subtotal_itens    numeric(12,2) not null default 0,
  mao_de_obra       numeric(12,2) not null default 0,
  total             numeric(12,2) not null default 0,      -- itens + mão de obra (valor à vista)
  forma_pagamento   text not null default 'pix' check (forma_pagamento in ('pix','dinheiro','cartao')),
  parcelas          int not null default 1,
  taxa_cartao       numeric(6,2) not null default 18,
  total_final       numeric(12,2) not null default 0,      -- valor cobrado (com acréscimo se cartão)
  sinal_percentual  numeric(6,2) not null default 50,
  sinal_valor       numeric(12,2) not null default 0,
  sinal_pago        boolean not null default false,
  restante_pago     boolean not null default false,
  status            text not null default 'orcamento' check (status in ('orcamento','aprovado','entregue','cancelado')),
  data_venda        date,
  data_entrega      date,
  observacoes       text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists idx_orcamentos_tenant on public.orcamentos(tenant_id);
create index if not exists idx_orcamentos_venda  on public.orcamentos(tenant_id, data_venda);

-- numeração sequencial por empresa (#1, #2, #3...)
create or replace function public.orcamento_before_save()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.numero is null then
    select coalesce(max(numero), 0) + 1 into new.numero
      from public.orcamentos where tenant_id = new.tenant_id;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_orcamento_save on public.orcamentos;
create trigger trg_orcamento_save before insert or update on public.orcamentos
  for each row execute function public.orcamento_before_save();

-- =====================================================================
--  SEGURANÇA (RLS)
-- =====================================================================
alter table public.tenants       enable row level security;
alter table public.profiles      enable row level security;
alter table public.configuracoes enable row level security;
alter table public.clientes      enable row level security;
alter table public.insumos       enable row level security;
alter table public.produtos      enable row level security;
alter table public.orcamentos    enable row level security;

-- Empresas: admin gerencia; usuário só enxerga a própria
drop policy if exists tenants_select on public.tenants;
create policy tenants_select on public.tenants for select
  using (public.is_platform_admin() or id = (select tenant_id from public.profiles where id = auth.uid()));
drop policy if exists tenants_admin_write on public.tenants;
create policy tenants_admin_write on public.tenants for all
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Perfis: cada um vê o seu; admin vê todos (só nome/e-mail, sem dados de venda)
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_platform_admin());
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles for all
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Dados da empresa: SOMENTE usuários da própria empresa (admin fica de fora)
drop policy if exists config_tenant on public.configuracoes;
create policy config_tenant on public.configuracoes for all
  using (tenant_id = public.my_tenant_id()) with check (tenant_id = public.my_tenant_id());

drop policy if exists clientes_tenant on public.clientes;
create policy clientes_tenant on public.clientes for all
  using (tenant_id = public.my_tenant_id()) with check (tenant_id = public.my_tenant_id());

drop policy if exists insumos_tenant on public.insumos;
create policy insumos_tenant on public.insumos for all
  using (tenant_id = public.my_tenant_id()) with check (tenant_id = public.my_tenant_id());

drop policy if exists produtos_tenant on public.produtos;
create policy produtos_tenant on public.produtos for all
  using (tenant_id = public.my_tenant_id()) with check (tenant_id = public.my_tenant_id());

drop policy if exists orcamentos_tenant on public.orcamentos;
create policy orcamentos_tenant on public.orcamentos for all
  using (tenant_id = public.my_tenant_id()) with check (tenant_id = public.my_tenant_id());

-- =====================================================================
--  TEMPO REAL (atualiza a tela automaticamente em todos os aparelhos)
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['clientes','insumos','produtos','orcamentos','configuracoes','tenants'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- =====================================================================
--  ÚLTIMO PASSO (rode separado, depois de criar SEU usuário em
--  Authentication > Users > Add user). Troque o e-mail abaixo:
--
--  insert into public.profiles (id, nome, email, role)
--  select id, 'Lucas', email, 'platform_admin' from auth.users
--   where email = 'SEU-EMAIL-ADMIN@exemplo.com'
--  on conflict (id) do update set role = 'platform_admin', tenant_id = null;
-- =====================================================================
