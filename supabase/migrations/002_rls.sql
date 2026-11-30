-- ============================================================
-- CRÔNICAS · 002_rls.sql — isolamento por campanha e permissões reais
-- Rode depois de 001_schema.sql.
-- Regra de ouro: nenhuma decisão de permissão depende do cliente.
-- ============================================================

alter table public.profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.sheets enable row level security;
alter table public.sheet_secrets enable row level security;
alter table public.rolls enable row level security;
alter table public.combats enable row level security;
alter table public.npcs enable row level security;
alter table public.audit_log enable row level security;
alter table public.notifications enable row level security;

-- ---------- funções auxiliares (security definer evita recursão de policy) ----------
create or replace function public.is_campaign_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.campaign_members m
    where m.campaign_id = cid and m.user_id = auth.uid() and m.status = 'ativo'
  ) or exists (
    select 1 from public.campaigns c where c.id = cid and c.gm_id = auth.uid()
  );
$$;

create or replace function public.is_campaign_gm(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.campaigns c where c.id = cid and c.gm_id = auth.uid());
$$;

create or replace function public.shares_campaign(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.campaign_members a
    join public.campaign_members b on a.campaign_id = b.campaign_id
    where a.user_id = auth.uid() and b.user_id = other
      and a.status = 'ativo' and b.status = 'ativo'
  );
$$;

grant execute on function public.is_campaign_member(uuid) to authenticated;
grant execute on function public.is_campaign_gm(uuid) to authenticated;
grant execute on function public.shares_campaign(uuid) to authenticated;

-- ---------- perfis ----------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_campaign(id) or exists (
    select 1 from public.campaigns c where c.gm_id = auth.uid()
      and exists (select 1 from public.campaign_members m where m.campaign_id = c.id and m.user_id = profiles.id)
  ));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- campanhas ----------
drop policy if exists campaigns_select on public.campaigns;
create policy campaigns_select on public.campaigns for select to authenticated
  using (public.is_campaign_member(id) or gm_id = auth.uid());

drop policy if exists campaigns_insert on public.campaigns;
create policy campaigns_insert on public.campaigns for insert to authenticated
  with check (gm_id = auth.uid());

drop policy if exists campaigns_update on public.campaigns;
create policy campaigns_update on public.campaigns for update to authenticated
  using (public.is_campaign_gm(id)) with check (public.is_campaign_gm(id));

drop policy if exists campaigns_delete on public.campaigns;
create policy campaigns_delete on public.campaigns for delete to authenticated
  using (public.is_campaign_gm(id));

-- ---------- vínculos ----------
drop policy if exists members_select on public.campaign_members;
create policy members_select on public.campaign_members for select to authenticated
  using (public.is_campaign_member(campaign_id) or user_id = auth.uid());

drop policy if exists members_insert on public.campaign_members;
create policy members_insert on public.campaign_members for insert to authenticated
  with check (public.is_campaign_gm(campaign_id) or user_id = auth.uid());

drop policy if exists members_update on public.campaign_members;
create policy members_update on public.campaign_members for update to authenticated
  using (public.is_campaign_gm(campaign_id) or user_id = auth.uid())
  with check (public.is_campaign_gm(campaign_id) or user_id = auth.uid());

drop policy if exists members_delete on public.campaign_members;
create policy members_delete on public.campaign_members for delete to authenticated
  using (public.is_campaign_gm(campaign_id) or user_id = auth.uid());

-- ---------- fichas ----------
drop policy if exists sheets_select on public.sheets;
create policy sheets_select on public.sheets for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_campaign_gm(campaign_id)
    or (
      public.is_campaign_member(campaign_id)
      and status = 'aprovada'
      and coalesce((select (c.config->'permissions'->>'playerSeeOthers')::boolean
                    from public.campaigns c where c.id = campaign_id), false)
    )
  );

drop policy if exists sheets_insert on public.sheets;
create policy sheets_insert on public.sheets for insert to authenticated
  with check (user_id = auth.uid() and public.is_campaign_member(campaign_id));

drop policy if exists sheets_update on public.sheets;
create policy sheets_update on public.sheets for update to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or (user_id = auth.uid() and public.is_campaign_member(campaign_id)
        and coalesce((select (c.config->'permissions'->>'playerEditSheet')::boolean
                      from public.campaigns c where c.id = campaign_id), true))
  )
  with check (
    public.is_campaign_gm(campaign_id)
    or (user_id = auth.uid() and public.is_campaign_member(campaign_id))
  );

drop policy if exists sheets_delete on public.sheets;
create policy sheets_delete on public.sheets for delete to authenticated
  using (public.is_campaign_gm(campaign_id) or user_id = auth.uid());

-- ---------- trava de campos e colunas administrativas ----------
create or replace function public.guard_sheet_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  locked text[];
  f text;
begin
  if public.is_campaign_gm(old.campaign_id) then
    return new;
  end if;

  if new.status is distinct from old.status
     or new.hidden is distinct from old.hidden
     or new.level is distinct from old.level
     or new.xp is distinct from old.xp then
    raise exception 'Somente o mestre pode alterar status, nível, XP ou visibilidade da ficha.';
  end if;

  locked := coalesce(old.locked_fields, '{}');
  foreach f in array locked loop
    if f = 'hp' and new.hp is distinct from old.hp then raise exception 'Campo travado pelo mestre: PV.'; end if;
    if f = 'energy' and new.energy is distinct from old.energy then raise exception 'Campo travado pelo mestre: energia.'; end if;
    if f = 'name' and new.name is distinct from old.name then raise exception 'Campo travado pelo mestre: nome.'; end if;
    if f = 'story' and (new.data->>'story') is distinct from (old.data->>'story') then raise exception 'Campo travado pelo mestre: história.'; end if;
    if f = 'notes' and (new.data->>'notes') is distinct from (old.data->>'notes') then raise exception 'Campo travado pelo mestre: anotações.'; end if;
    if f = 'custom' and (new.data->'custom') is distinct from (old.data->'custom') then raise exception 'Campo travado pelo mestre: campos do universo.'; end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_guard_sheet on public.sheets;
create trigger trg_guard_sheet before update on public.sheets
for each row execute function public.guard_sheet_update();

-- ---------- segredos do mestre ----------
drop policy if exists secrets_all on public.sheet_secrets;
create policy secrets_all on public.sheet_secrets for all to authenticated
  using (public.is_campaign_gm(campaign_id))
  with check (public.is_campaign_gm(campaign_id));

-- ---------- rolagens ----------
drop policy if exists rolls_select on public.rolls;
create policy rolls_select on public.rolls for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or (public.is_campaign_member(campaign_id) and (
      visibility = 'publica'
      or user_id = auth.uid()
      or (visibility = 'mestre' and public.is_campaign_gm(campaign_id))
    ))
  );

drop policy if exists rolls_insert on public.rolls;
create policy rolls_insert on public.rolls for insert to authenticated
  with check (user_id = auth.uid() and public.is_campaign_member(campaign_id));

drop policy if exists rolls_delete on public.rolls;
create policy rolls_delete on public.rolls for delete to authenticated
  using (user_id = auth.uid() or public.is_campaign_gm(campaign_id));

-- ---------- combates ----------
drop policy if exists combats_select on public.combats;
create policy combats_select on public.combats for select to authenticated
  using (public.is_campaign_member(campaign_id));

drop policy if exists combats_write on public.combats;
create policy combats_write on public.combats for all to authenticated
  using (public.is_campaign_gm(campaign_id))
  with check (public.is_campaign_gm(campaign_id));

-- ---------- bestiário ----------
drop policy if exists npcs_select on public.npcs;
create policy npcs_select on public.npcs for select to authenticated
  using (public.is_campaign_gm(campaign_id) or (public.is_campaign_member(campaign_id) and visible));

drop policy if exists npcs_write on public.npcs;
create policy npcs_write on public.npcs for all to authenticated
  using (public.is_campaign_gm(campaign_id))
  with check (public.is_campaign_gm(campaign_id));

-- ---------- auditoria ----------
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated
  using (public.is_campaign_gm(campaign_id));

drop policy if exists audit_insert on public.audit_log;
create policy audit_insert on public.audit_log for insert to authenticated
  with check (public.is_campaign_member(campaign_id));

-- ---------- notificações ----------
drop policy if exists notif_own on public.notifications;
create policy notif_own on public.notifications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- entrar por código de convite ----------
create or replace function public.join_campaign(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  c record;
  taken int;
begin
  select * into c from public.campaigns
   where upper(invite_code) = upper(trim(code)) and archived = false;
  if not found then raise exception 'Código de convite inválido.'; end if;

  if exists (select 1 from public.campaign_members m
             where m.campaign_id = c.id and m.user_id = auth.uid()) then
    return c.id;
  end if;

  select count(*) into taken from public.campaign_members
   where campaign_id = c.id and status = 'ativo';
  if taken >= c.max_players then raise exception 'A mesa já está cheia.'; end if;

  insert into public.campaign_members (campaign_id, user_id, role, status)
  values (c.id, auth.uid(), 'jogador',
          case when coalesce((c.config->'permissions'->>'autoApproveSheets')::boolean, false)
               then 'ativo' else 'ativo' end);

  insert into public.audit_log (campaign_id, user_id, action, detail)
  values (c.id, auth.uid(), 'membro.entrou', 'Entrou pelo código de convite');

  return c.id;
end $$;

grant execute on function public.join_campaign(text) to authenticated;
