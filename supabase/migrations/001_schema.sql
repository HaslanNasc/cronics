-- ============================================================
-- CRÔNICAS · Sistema Universal de RPG
-- 001_schema.sql — estrutura base (Postgres / Supabase)
-- Execute no SQL Editor do Supabase, nesta ordem: 001, 002.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- perfis ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  email text not null,
  avatar text default '',
  bio text default '',
  preferences jsonb not null default '{"theme":"dark","diceSound":true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- campanhas ----------
-- config guarda atributos, perícias, graus, regras, permissões, campos e travas.
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  gm_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 70),
  universe text default 'Universo Original',
  description text default '',
  story text default '',
  cover_preset text default 'arcano',
  max_players int not null default 6 check (max_players between 1 and 30),
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)),
  archived boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  gm_notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists campaigns_gm_idx on public.campaigns(gm_id);
create index if not exists campaigns_invite_idx on public.campaigns(invite_code);

-- ---------- vínculo campanha <-> usuário ----------
create table if not exists public.campaign_members (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'jogador' check (role in ('mestre','jogador')),
  status text not null default 'pendente' check (status in ('pendente','ativo','recusado','saiu')),
  joined_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);

create index if not exists members_user_idx on public.campaign_members(user_id);
create index if not exists members_campaign_idx on public.campaign_members(campaign_id);

-- ---------- fichas ----------
-- Colunas consultáveis em destaque; o restante (história, habilidades,
-- transformações, inventário, campos do universo) fica em data jsonb.
create table if not exists public.sheets (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  status text not null default 'pendente' check (status in ('pendente','aprovada','reprovada')),
  level int not null default 1 check (level between 1 and 99),
  xp int not null default 0,
  hp int not null default 20,
  hp_max int not null default 20,
  energy int not null default 0,
  energy_max int not null default 0,
  defense int not null default 10,
  movement int not null default 9,
  base_attributes jsonb not null default '{}'::jsonb,
  data jsonb not null default '{}'::jsonb,
  locked_fields text[] not null default '{}',
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, user_id, name)
);

create index if not exists sheets_campaign_idx on public.sheets(campaign_id);
create index if not exists sheets_user_idx on public.sheets(user_id);

-- ---------- segredos do mestre (nunca legíveis por jogadores) ----------
create table if not exists public.sheet_secrets (
  sheet_id uuid primary key references public.sheets(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  gm_notes text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------- rolagens ----------
create table if not exists public.rolls (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  sheet_id uuid references public.sheets(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '',
  formula text not null,
  mode text not null default 'formula' check (mode in ('formula','op')),
  total numeric not null,
  dice jsonb not null default '[]'::jsonb,
  terms jsonb not null default '[]'::jsonb,
  crit boolean not null default false,
  fumble boolean not null default false,
  visibility text not null default 'publica' check (visibility in ('publica','privada','mestre')),
  created_at timestamptz not null default now()
);

create index if not exists rolls_campaign_idx on public.rolls(campaign_id, created_at desc);

-- ---------- combates ----------
create table if not exists public.combats (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  name text not null default 'Combate',
  status text not null default 'ativo' check (status in ('ativo','encerrado')),
  round int not null default 1,
  turn int not null default 0,
  participants jsonb not null default '[]'::jsonb,
  log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists combats_campaign_idx on public.combats(campaign_id);

-- ---------- bestiário ----------
create table if not exists public.npcs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  name text not null,
  kind text default 'inimigo',
  avatar text default '',
  hp int not null default 10,
  hp_max int not null default 10,
  defense int not null default 10,
  attack text default '',
  description text default '',
  gm_notes text default '',
  visible boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists npcs_campaign_idx on public.npcs(campaign_id);

-- ---------- auditoria ----------
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  detail text default '',
  created_at timestamptz not null default now()
);

create index if not exists audit_campaign_idx on public.audit_log(campaign_id, created_at desc);

-- ---------- notificações ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete cascade,
  kind text default 'info',
  text text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notif_user_idx on public.notifications(user_id, read);

-- ---------- gatilho de updated_at ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','campaigns','sheets','combats'] loop
    execute format('drop trigger if exists trg_touch_%1$s on public.%1$s', t);
    execute format('create trigger trg_touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- novo usuário -> perfil ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();
