-- ToDoing initial Supabase schema, RLS policies, triggers, and transactional RPCs

create extension if not exists pgcrypto;

-- 1. Profiles
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  character_name text not null default '' check (char_length(character_name) <= 24),
  appearance jsonb not null default '{"skin": 0}'::jsonb
    check (
      jsonb_typeof(appearance) = 'object'
      and (appearance ? 'skin')
      and (appearance->>'skin') ~ '^[0-2]$'
    ),
  outfit text not null default 'Wayfarer'
    check (outfit in ('Wayfarer', 'Moonweaver', 'Emberguard', 'Verdant', 'Astral', 'Rosecrest')),
  xp integer not null default 0 check (xp >= 0),
  coins integer not null default 0 check (coins >= 0),
  current_day integer not null default 1 check (current_day between 1 and 21),
  passes text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Daily progress
create table if not exists public.daily_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  day integer not null check (day between 1 and 21),
  status text not null default 'in_progress' check (status in ('locked', 'in_progress', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- 3. Missions
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day integer not null check (day between 1 and 21),
  mission_type text not null
    check (mission_type in ('Studying', 'Hackathon', 'Coding', 'Exercise', 'Singing', 'Dancing', 'Reading', 'Chess')),
  distraction_type text
    check (
      distraction_type is null
      or distraction_type in (
        'Instagram',
        'Netflix/TV',
        'Friends/Messages',
        'Procrastination',
        'Household Chores',
        'Family Arguments',
        'Unexpected Plans'
      )
    ),
  status text not null default 'selected'
    check (status in ('selected', 'assigned', 'battling', 'won', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day, mission_type)
);

-- 4. Battle results
create table if not exists public.battle_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  won boolean not null,
  score integer not null check (score >= 0),
  completed_at timestamptz not null default now()
);

-- 5. Player inventory (outfits + potions)
create table if not exists public.player_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null
    check (
      item_id in (
        'outfit:Wayfarer',
        'outfit:Moonweaver',
        'outfit:Emberguard',
        'outfit:Verdant',
        'outfit:Astral',
        'outfit:Rosecrest',
        'potion:Focus',
        'potion:Shield',
        'potion:Energy'
      )
    ),
  quantity integer not null default 0 check (quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, item_id)
);

-- Indexes
create index if not exists idx_daily_progress_user_status
  on public.daily_progress (user_id, status);

create index if not exists idx_missions_user_day
  on public.missions (user_id, day);

create index if not exists idx_battle_results_user_mission
  on public.battle_results (user_id, mission_id, completed_at desc);

create index if not exists idx_player_inventory_user
  on public.player_inventory (user_id);

-- Updated-at helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_daily_progress_updated_at on public.daily_progress;
create trigger trg_daily_progress_updated_at
  before update on public.daily_progress
  for each row execute function public.set_updated_at();

drop trigger if exists trg_missions_updated_at on public.missions;
create trigger trg_missions_updated_at
  before update on public.missions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_player_inventory_updated_at on public.player_inventory;
create trigger trg_player_inventory_updated_at
  before update on public.player_inventory
  for each row execute function public.set_updated_at();

-- Helper: seed starter rows for a user (idempotent)
create or replace function public.seed_player_rows(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  insert into public.daily_progress (user_id, day, status)
  values (p_user_id, 1, 'in_progress')
  on conflict (user_id, day) do nothing;

  insert into public.player_inventory (user_id, item_id, quantity)
  values
    (p_user_id, 'outfit:Wayfarer', 1),
    (p_user_id, 'outfit:Moonweaver', 1),
    (p_user_id, 'outfit:Emberguard', 1)
  on conflict (user_id, item_id) do nothing;
end;
$$;

-- Auth user trigger
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_player_rows(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Guard sensitive profile columns from direct client writes
create or replace function public.guard_profile_mutations()
returns trigger
language plpgsql
as $$
begin
  if current_setting('todoing.server_mutation', true) is distinct from 'true'
     and current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    if new.xp is distinct from old.xp
       or new.coins is distinct from old.coins
       or new.current_day is distinct from old.current_day
       or new.passes is distinct from old.passes then
      raise exception 'Economy and progression fields must be updated via server functions.';
    end if;

    if new.outfit is distinct from old.outfit then
      if not exists (
        select 1
        from public.player_inventory pi
        where pi.user_id = old.user_id
          and pi.item_id = 'outfit:' || new.outfit
          and pi.quantity > 0
      ) then
        raise exception 'Outfit is not owned.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_mutations on public.profiles;
create trigger trg_guard_profile_mutations
  before update on public.profiles
  for each row execute function public.guard_profile_mutations();

-- Guard mission rules (max 3 per day, cannot directly forge completion)
create or replace function public.guard_mission_mutations()
returns trigger
language plpgsql
as $$
declare
  v_count integer;
begin
  if current_setting('todoing.server_mutation', true) is distinct from 'true'
     and current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    if tg_op = 'INSERT' then
      if new.status in ('won', 'completed') then
        raise exception 'Cannot insert pre-completed missions directly.';
      end if;
      select count(*) into v_count
      from public.missions
      where user_id = new.user_id and day = new.day;
      if v_count >= 3 then
        raise exception 'A maximum of 3 missions may be selected per day.';
      end if;
    elsif tg_op = 'UPDATE' then
      if old.status = 'completed' then
        raise exception 'Completed missions cannot be modified.';
      end if;
      if new.status in ('won', 'completed') and new.status is distinct from old.status then
        raise exception 'Battle wins and mission completions must be verified server-side.';
      end if;
    elsif tg_op = 'DELETE' then
      if old.status = 'completed' then
        raise exception 'Completed missions cannot be removed.';
      end if;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists trg_guard_mission_mutations on public.missions;
create trigger trg_guard_mission_mutations
  before insert or update or delete on public.missions
  for each row execute function public.guard_mission_mutations();

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.daily_progress enable row level security;
alter table public.missions enable row level security;
alter table public.battle_results enable row level security;
alter table public.player_inventory enable row level security;

-- profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and xp = 0
    and coins = 0
    and current_day = 1
    and passes = '{}'::text[]
    and outfit in ('Wayfarer', 'Moonweaver', 'Emberguard')
  );

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- daily_progress policies (read-only to client; mutated via server RPCs)
drop policy if exists "daily_progress_select_own" on public.daily_progress;
create policy "daily_progress_select_own" on public.daily_progress
  for select to authenticated
  using (auth.uid() = user_id);

-- missions policies
drop policy if exists "missions_select_own" on public.missions;
create policy "missions_select_own" on public.missions
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "missions_insert_own" on public.missions;
create policy "missions_insert_own" on public.missions
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "missions_update_own" on public.missions;
create policy "missions_update_own" on public.missions
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "missions_delete_own" on public.missions;
create policy "missions_delete_own" on public.missions
  for delete to authenticated
  using (auth.uid() = user_id);

-- battle_results policies (read-only to client; recorded via Edge Function)
drop policy if exists "battle_results_select_own" on public.battle_results;
create policy "battle_results_select_own" on public.battle_results
  for select to authenticated
  using (auth.uid() = user_id);

-- player_inventory policies (read-only to client; mutated via Edge Function)
drop policy if exists "player_inventory_select_own" on public.player_inventory;
create policy "player_inventory_select_own" on public.player_inventory
  for select to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- Server-side transactional RPCs (called by Edge Functions using service_role)
-- ============================================================================

create or replace function public.rpc_ensure_profile(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.rpc_record_battle(
  p_user_id uuid,
  p_day integer,
  p_mission_type text,
  p_won boolean,
  p_score integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mission public.missions%rowtype;
  v_result_id uuid;
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);

  select * into v_mission
  from public.missions
  where user_id = p_user_id
    and day = p_day
    and mission_type = p_mission_type
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'mission_not_found');
  end if;

  if v_mission.distraction_type is null then
    return jsonb_build_object('ok', false, 'error', 'distraction_not_assigned');
  end if;

  if v_mission.status = 'completed' then
    return jsonb_build_object('ok', false, 'error', 'mission_already_completed');
  end if;

  if p_score < 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_score');
  end if;

  insert into public.battle_results (user_id, mission_id, won, score)
  values (p_user_id, v_mission.id, p_won, p_score)
  returning id into v_result_id;

  if p_won then
    update public.missions
    set status = 'won'
    where id = v_mission.id;
  elsif v_mission.status = 'assigned' then
    update public.missions
    set status = 'battling'
    where id = v_mission.id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'battleResultId', v_result_id,
    'missionId', v_mission.id,
    'won', p_won,
    'score', p_score
  );
end;
$$;

create or replace function public.rpc_claim_mission_reward(
  p_user_id uuid,
  p_day integer,
  p_mission_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_mission public.missions%rowtype;
  v_total_missions integer;
  v_completed_missions integer;
  v_day_completed boolean := false;
  v_pass_name text;
  v_passes text[];
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);

  select * into v_profile
  from public.profiles
  where user_id = p_user_id
  for update;

  if p_day is distinct from v_profile.current_day then
    return jsonb_build_object('ok', false, 'error', 'invalid_day');
  end if;

  select * into v_mission
  from public.missions
  where user_id = p_user_id
    and day = p_day
    and mission_type = p_mission_type
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'mission_not_found');
  end if;

  if v_mission.status = 'completed' then
    return jsonb_build_object('ok', false, 'error', 'duplicate_claim');
  end if;

  if v_mission.distraction_type is null then
    return jsonb_build_object('ok', false, 'error', 'distraction_not_assigned');
  end if;

  if not exists (
    select 1
    from public.battle_results br
    where br.user_id = p_user_id
      and br.mission_id = v_mission.id
      and br.won = true
  ) then
    return jsonb_build_object('ok', false, 'error', 'battle_not_won');
  end if;

  update public.missions
  set status = 'completed'
  where id = v_mission.id;

  select count(*), count(*) filter (where status = 'completed')
  into v_total_missions, v_completed_missions
  from public.missions
  where user_id = p_user_id and day = p_day;

  v_passes := coalesce(v_profile.passes, '{}'::text[]);

  if v_total_missions > 0 and v_completed_missions = v_total_missions then
    v_day_completed := true;
    insert into public.daily_progress (user_id, day, status, completed_at)
    values (p_user_id, p_day, 'completed', now())
    on conflict (user_id, day) do update
      set status = 'completed',
          completed_at = coalesce(public.daily_progress.completed_at, now());

    v_pass_name := case p_day
      when 1 then 'Wayfarer Pass'
      when 5 then 'Grove Pass'
      when 9 then 'Frost Pass'
      when 14 then 'Summit Pass'
      when 21 then 'Legend Pass'
      else null
    end;

    if v_pass_name is not null and not (v_pass_name = any(v_passes)) then
      v_passes := array_append(v_passes, v_pass_name);
    end if;
  end if;

  update public.profiles
  set xp = xp + 40,
      coins = coins + 20,
      passes = v_passes
  where user_id = p_user_id
  returning * into v_profile;

  return jsonb_build_object(
    'ok', true,
    'xp', v_profile.xp,
    'coins', v_profile.coins,
    'passes', v_profile.passes,
    'dayCompleted', v_day_completed
  );
end;
$$;

create or replace function public.rpc_purchase_item(
  p_user_id uuid,
  p_item_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_cost integer;
  v_is_outfit boolean := false;
  v_outfit_name text;
  v_existing_qty integer := 0;
  v_new_qty integer;
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);

  case p_item_id
    when 'outfit:Verdant' then v_cost := 60; v_is_outfit := true; v_outfit_name := 'Verdant';
    when 'outfit:Astral' then v_cost := 60; v_is_outfit := true; v_outfit_name := 'Astral';
    when 'outfit:Rosecrest' then v_cost := 60; v_is_outfit := true; v_outfit_name := 'Rosecrest';
    when 'potion:Focus' then v_cost := 30;
    when 'potion:Shield' then v_cost := 25;
    when 'potion:Energy' then v_cost := 35;
    else
      return jsonb_build_object('ok', false, 'error', 'invalid_item');
  end case;

  select * into v_profile
  from public.profiles
  where user_id = p_user_id
  for update;

  select quantity into v_existing_qty
  from public.player_inventory
  where user_id = p_user_id and item_id = p_item_id
  for update;

  if v_is_outfit and coalesce(v_existing_qty, 0) > 0 then
    return jsonb_build_object('ok', false, 'error', 'already_owned');
  end if;

  if v_profile.coins < v_cost then
    return jsonb_build_object('ok', false, 'error', 'insufficient_coins');
  end if;

  insert into public.player_inventory (user_id, item_id, quantity)
  values (p_user_id, p_item_id, 1)
  on conflict (user_id, item_id) do update
    set quantity = public.player_inventory.quantity + 1
  returning quantity into v_new_qty;

  update public.profiles
  set coins = coins - v_cost,
      outfit = case when v_is_outfit then v_outfit_name else outfit end
  where user_id = p_user_id
  returning * into v_profile;

  return jsonb_build_object(
    'ok', true,
    'coins', v_profile.coins,
    'outfit', v_profile.outfit,
    'itemId', p_item_id,
    'quantity', v_new_qty
  );
end;
$$;

create or replace function public.rpc_equip_outfit(
  p_user_id uuid,
  p_outfit text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owned integer;
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);

  if p_outfit not in ('Wayfarer', 'Moonweaver', 'Emberguard', 'Verdant', 'Astral', 'Rosecrest') then
    return jsonb_build_object('ok', false, 'error', 'invalid_outfit');
  end if;

  select quantity into v_owned
  from public.player_inventory
  where user_id = p_user_id and item_id = 'outfit:' || p_outfit;

  if coalesce(v_owned, 0) < 1 then
    return jsonb_build_object('ok', false, 'error', 'outfit_not_owned');
  end if;

  update public.profiles
  set outfit = p_outfit
  where user_id = p_user_id;

  return jsonb_build_object('ok', true, 'outfit', p_outfit);
end;
$$;

create or replace function public.rpc_consume_potion(
  p_user_id uuid,
  p_potion text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item_id text;
  v_qty integer;
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);

  if p_potion not in ('Focus', 'Shield', 'Energy') then
    return jsonb_build_object('ok', false, 'error', 'invalid_potion');
  end if;

  v_item_id := 'potion:' || p_potion;

  select quantity into v_qty
  from public.player_inventory
  where user_id = p_user_id and item_id = v_item_id
  for update;

  if coalesce(v_qty, 0) < 1 then
    return jsonb_build_object('ok', false, 'error', 'no_potion_available');
  end if;

  update public.player_inventory
  set quantity = quantity - 1
  where user_id = p_user_id and item_id = v_item_id
  returning quantity into v_qty;

  return jsonb_build_object('ok', true, 'potion', p_potion, 'quantity', v_qty);
end;
$$;

create or replace function public.rpc_advance_day(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_status text;
  v_next_day integer;
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);

  select * into v_profile
  from public.profiles
  where user_id = p_user_id
  for update;

  if v_profile.current_day >= 21 then
    return jsonb_build_object('ok', false, 'error', 'adventure_already_final_day');
  end if;

  select status into v_status
  from public.daily_progress
  where user_id = p_user_id and day = v_profile.current_day;

  if v_status is distinct from 'completed' then
    return jsonb_build_object('ok', false, 'error', 'current_day_not_completed');
  end if;

  v_next_day := v_profile.current_day + 1;

  update public.profiles
  set current_day = v_next_day
  where user_id = p_user_id;

  insert into public.daily_progress (user_id, day, status)
  values (p_user_id, v_next_day, 'in_progress')
  on conflict (user_id, day) do nothing;

  return jsonb_build_object('ok', true, 'currentDay', v_next_day);
end;
$$;

create or replace function public.rpc_reset_adventure(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('todoing.server_mutation', 'true', true);

  delete from public.battle_results where user_id = p_user_id;
  delete from public.missions where user_id = p_user_id;
  delete from public.daily_progress where user_id = p_user_id;
  delete from public.player_inventory where user_id = p_user_id;

  insert into public.profiles (user_id, character_name, appearance, outfit, xp, coins, current_day, passes)
  values (p_user_id, '', '{"skin": 0}'::jsonb, 'Wayfarer', 0, 0, 1, '{}'::text[])
  on conflict (user_id) do update
    set character_name = '',
        appearance = '{"skin": 0}'::jsonb,
        outfit = 'Wayfarer',
        xp = 0,
        coins = 0,
        current_day = 1,
        passes = '{}'::text[];

  insert into public.daily_progress (user_id, day, status)
  values (p_user_id, 1, 'in_progress');

  insert into public.player_inventory (user_id, item_id, quantity)
  values
    (p_user_id, 'outfit:Wayfarer', 1),
    (p_user_id, 'outfit:Moonweaver', 1),
    (p_user_id, 'outfit:Emberguard', 1);

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.rpc_migrate_guest_state(
  p_user_id uuid,
  p_payload jsonb,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_has_remote_progress boolean := false;
  v_name text;
  v_skin integer;
  v_outfit text;
  v_day integer;
  v_xp integer;
  v_coins integer;
  v_days_done integer[];
  v_passes text[] := '{}'::text[];
  v_owned text[];
  v_selected jsonb;
  v_completed jsonb;
  v_assignments jsonb;
  v_best jsonb;
  v_inv jsonb;
  v_mission_names text[] := array['Studying','Hackathon','Coding','Exercise','Singing','Dancing','Reading','Chess'];
  v_distraction_names text[] := array['Instagram','Netflix/TV','Friends/Messages','Procrastination','Household Chores','Family Arguments','Unexpected Plans'];
  v_m_idx integer;
  v_d_idx integer;
  v_m_name text;
  v_d_name text;
  v_m_status text;
  v_mission_id uuid;
  v_best_score integer;
  v_d integer;
  v_outfit_item text;
  v_potion text;
  v_qty integer;
begin
  perform set_config('todoing.server_mutation', 'true', true);
  perform public.seed_player_rows(p_user_id);

  select * into v_profile
  from public.profiles
  where user_id = p_user_id
  for update;

  v_has_remote_progress := (
    coalesce(v_profile.character_name, '') <> ''
    or v_profile.xp > 0
    or v_profile.coins > 0
    or v_profile.current_day > 1
    or cardinality(v_profile.passes) > 0
    or exists (select 1 from public.daily_progress dp where dp.user_id = p_user_id and dp.status = 'completed')
    or exists (select 1 from public.missions m where m.user_id = p_user_id)
  );

  if v_has_remote_progress and not p_force then
    return jsonb_build_object('ok', false, 'error', 'remote_exists');
  end if;

  -- Validate and sanitize guest payload
  v_name := left(trim(coalesce(p_payload->>'name', '')), 24);
  v_skin := greatest(0, least(2, coalesce((p_payload->>'skin')::integer, 0)));
  v_day := greatest(1, least(21, coalesce((p_payload->>'day')::integer, 1)));

  v_outfit := coalesce(p_payload->>'outfit', 'Wayfarer');
  if v_outfit not in ('Wayfarer', 'Moonweaver', 'Emberguard', 'Verdant', 'Astral', 'Rosecrest') then
    v_outfit := 'Wayfarer';
  end if;

  -- Bounded deterministic sanity caps for guest migration (21 days * 3 missions + buffer)
  v_xp := greatest(0, least(2640, coalesce((p_payload->>'xp')::integer, 0)));
  v_coins := greatest(0, least(1320, coalesce((p_payload->>'coins')::integer, 0)));

  select coalesce(array_agg(distinct d order by d), '{}'::integer[])
  into v_days_done
  from jsonb_array_elements_text(coalesce(p_payload->'daysDone', '[]'::jsonb)) as t(val)
  cross join lateral (select nullif(regexp_replace(t.val, '[^0-9]', '', 'g'), '')::integer as d) s
  where d between 1 and 21;

  if 1 = any(v_days_done) then v_passes := array_append(v_passes, 'Wayfarer Pass'); end if;
  if 5 = any(v_days_done) then v_passes := array_append(v_passes, 'Grove Pass'); end if;
  if 9 = any(v_days_done) then v_passes := array_append(v_passes, 'Frost Pass'); end if;
  if 14 = any(v_days_done) then v_passes := array_append(v_passes, 'Summit Pass'); end if;
  if 21 = any(v_days_done) then v_passes := array_append(v_passes, 'Legend Pass'); end if;

  select coalesce(array_agg(distinct o), array['Wayfarer','Moonweaver','Emberguard'])
  into v_owned
  from jsonb_array_elements_text(coalesce(p_payload->'owned', '["Wayfarer","Moonweaver","Emberguard"]'::jsonb)) as o
  where o in ('Wayfarer', 'Moonweaver', 'Emberguard', 'Verdant', 'Astral', 'Rosecrest');

  if not (v_outfit = any(v_owned)) then
    v_outfit := 'Wayfarer';
  end if;

  -- Replace account data only when empty or explicitly forced
  delete from public.battle_results where user_id = p_user_id;
  delete from public.missions where user_id = p_user_id;
  delete from public.daily_progress where user_id = p_user_id;
  delete from public.player_inventory where user_id = p_user_id;

  update public.profiles
  set character_name = v_name,
      appearance = jsonb_build_object('skin', v_skin),
      outfit = v_outfit,
      xp = v_xp,
      coins = v_coins,
      current_day = v_day,
      passes = v_passes
  where user_id = p_user_id;

  foreach v_d in array v_days_done loop
    insert into public.daily_progress (user_id, day, status, completed_at)
    values (p_user_id, v_d, 'completed', now())
    on conflict (user_id, day) do nothing;
  end loop;

  insert into public.daily_progress (user_id, day, status)
  values (p_user_id, v_day, case when v_day = any(v_days_done) then 'completed' else 'in_progress' end)
  on conflict (user_id, day) do nothing;

  -- Outfits (starters always owned)
  foreach v_outfit_item in array array['Wayfarer','Moonweaver','Emberguard'] loop
    insert into public.player_inventory (user_id, item_id, quantity)
    values (p_user_id, 'outfit:' || v_outfit_item, 1)
    on conflict (user_id, item_id) do nothing;
  end loop;

  foreach v_outfit_item in array v_owned loop
    insert into public.player_inventory (user_id, item_id, quantity)
    values (p_user_id, 'outfit:' || v_outfit_item, 1)
    on conflict (user_id, item_id) do nothing;
  end loop;

  v_inv := coalesce(p_payload->'inventory', '{}'::jsonb);
  foreach v_potion in array array['Focus','Shield','Energy'] loop
    v_qty := greatest(0, least(99, coalesce((v_inv->>v_potion)::integer, 0)));
    if v_qty > 0 then
      insert into public.player_inventory (user_id, item_id, quantity)
      values (p_user_id, 'potion:' || v_potion, v_qty)
      on conflict (user_id, item_id) do update set quantity = excluded.quantity;
    end if;
  end loop;

  v_selected := coalesce(p_payload->'selected', '[]'::jsonb);
  v_completed := coalesce(p_payload->'completed', '[]'::jsonb);
  v_assignments := coalesce(p_payload->'assignments', '{}'::jsonb);
  v_best := coalesce(p_payload->'best', '{}'::jsonb);

  for i in 0..least(2, jsonb_array_length(v_selected) - 1) loop
    v_m_idx := (v_selected->>i)::integer;
    if v_m_idx between 0 and 7 then
      v_m_name := v_mission_names[v_m_idx + 1];
      v_d_idx := (v_assignments->>(v_m_idx::text))::integer;
      if v_d_idx between 0 and 6 then
        v_d_name := v_distraction_names[v_d_idx + 1];
      else
        v_d_name := null;
      end if;

      v_m_status := case
        when exists (
          select 1 from jsonb_array_elements_text(v_completed) c where c::integer = v_m_idx
        ) then 'completed'
        when v_d_name is not null then 'assigned'
        else 'selected'
      end;

      insert into public.missions (user_id, day, mission_type, distraction_type, status)
      values (p_user_id, v_day, v_m_name, v_d_name, v_m_status)
      on conflict (user_id, day, mission_type) do update
        set distraction_type = excluded.distraction_type,
            status = excluded.status
      returning id into v_mission_id;

      v_best_score := (v_best->>(v_m_idx::text))::integer;
      if v_best_score is not null and v_best_score >= 1 then
        insert into public.battle_results (user_id, mission_id, won, score)
        values (p_user_id, v_mission_id, true, v_best_score);
      end if;
    end if;
  end loop;

  -- Preserve historical speed records from completed days when not in current day selection
  if cardinality(v_days_done) > 0 then
    for v_m_idx in 0..7 loop
      v_best_score := (v_best->>(v_m_idx::text))::integer;
      if v_best_score is not null and v_best_score >= 1
         and not exists (
           select 1 from jsonb_array_elements_text(v_selected) s where s::integer = v_m_idx
         ) then
        v_m_name := v_mission_names[v_m_idx + 1];
        insert into public.missions (user_id, day, mission_type, distraction_type, status)
        values (p_user_id, v_days_done[1], v_m_name, 'Procrastination', 'completed')
        on conflict (user_id, day, mission_type) do nothing
        returning id into v_mission_id;

        if v_mission_id is not null then
          insert into public.battle_results (user_id, mission_id, won, score)
          values (p_user_id, v_mission_id, true, v_best_score);
        end if;
      end if;
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'migrated', true);
end;
$$;

-- Restrict direct execution of privileged RPCs to service_role (Edge Functions)
revoke all on function public.seed_player_rows(uuid) from public, anon, authenticated;
grant execute on function public.seed_player_rows(uuid) to service_role;

revoke all on function public.rpc_ensure_profile(uuid) from public, anon, authenticated;
grant execute on function public.rpc_ensure_profile(uuid) to service_role;

revoke all on function public.rpc_record_battle(uuid, integer, text, boolean, integer) from public, anon, authenticated;
grant execute on function public.rpc_record_battle(uuid, integer, text, boolean, integer) to service_role;

revoke all on function public.rpc_claim_mission_reward(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.rpc_claim_mission_reward(uuid, integer, text) to service_role;

revoke all on function public.rpc_purchase_item(uuid, text) from public, anon, authenticated;
grant execute on function public.rpc_purchase_item(uuid, text) to service_role;

revoke all on function public.rpc_equip_outfit(uuid, text) from public, anon, authenticated;
grant execute on function public.rpc_equip_outfit(uuid, text) to service_role;

revoke all on function public.rpc_consume_potion(uuid, text) from public, anon, authenticated;
grant execute on function public.rpc_consume_potion(uuid, text) to service_role;

revoke all on function public.rpc_advance_day(uuid) from public, anon, authenticated;
grant execute on function public.rpc_advance_day(uuid) to service_role;

revoke all on function public.rpc_reset_adventure(uuid) from public, anon, authenticated;
grant execute on function public.rpc_reset_adventure(uuid) to service_role;

revoke all on function public.rpc_migrate_guest_state(uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.rpc_migrate_guest_state(uuid, jsonb, boolean) to service_role;
