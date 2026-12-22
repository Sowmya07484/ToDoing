import {
  distractions,
  initialState,
  missions,
  passes,
  potions,
  starterOutfits,
  type GameState,
  type Phase,
  type Potion,
} from '../game/data'
import type { Outfit } from '../game/art'
import { getSupabaseEnv, supabase } from './supabase'

export const OWNER_STORAGE_KEY = 'todoing-adventure-owner-v1'

export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'error'

type ProfileRow = {
  user_id: string
  character_name: string
  appearance: { skin?: number } | null
  outfit: Outfit
  xp: number
  coins: number
  current_day: number
  passes: string[]
}

type DailyProgressRow = {
  day: number
  status: 'locked' | 'in_progress' | 'completed'
}

type MissionRow = {
  id: string
  day: number
  mission_type: string
  distraction_type: string | null
  status: 'selected' | 'assigned' | 'battling' | 'won' | 'completed'
}

type BattleResultRow = {
  mission_id: string
  won: boolean
  score: number
}

type InventoryRow = {
  item_id: string
  quantity: number
}

export type ActionResult<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: string; status?: number }

const VALID_OUTFITS = new Set<Outfit>([
  'Wayfarer',
  'Moonweaver',
  'Emberguard',
  'Verdant',
  'Astral',
  'Rosecrest',
])

export function getLocalOwner(): string {
  try {
    return localStorage.getItem(OWNER_STORAGE_KEY) ?? 'guest'
  } catch {
    return 'guest'
  }
}

export function setLocalOwner(owner: string) {
  try {
    localStorage.setItem(OWNER_STORAGE_KEY, owner)
  } catch {
    /* Storage may be unavailable. */
  }
}

export function hasMeaningfulProgress(state: GameState): boolean {
  if (state.name.trim().length > 0) return true
  if (state.xp > 0 || state.coins > 0 || state.day > 1) return true
  if (state.daysDone.length > 0 || state.selected.length > 0) return true
  if (state.owned.some((o) => !starterOutfits.includes(o))) return true
  return Object.values(state.inventory).some((qty) => qty > 0)
}

export function formatActionError(code: string): string {
  switch (code) {
    case 'duplicate_claim':
      return 'Reward for this mission has already been claimed.'
    case 'already_owned':
      return 'You already own this outfit.'
    case 'insufficient_coins':
      return 'Not enough coins for this purchase.'
    case 'battle_not_won':
      return 'Defeat the enemy in battle before claiming rewards.'
    case 'no_potion_available':
      return 'You do not have any of that potion remaining.'
    case 'current_day_not_completed':
      return 'Complete all selected commitments before advancing to the next day.'
    case 'remote_exists':
      return 'This account already has saved progress.'
    case 'unauthorized':
    case 'missing_authorization':
      return 'Your session expired. Please sign in again.'
    default:
      return code.replace(/_/g, ' ')
  }
}

async function callEdgeFunction<T>(
  functionName: 'game-action' | 'migrate-guest',
  payload: unknown
): Promise<ActionResult<T>> {
  if (!supabase) return { ok: false, error: 'supabase_unconfigured' }
  const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv()
  if (!supabaseUrl || !supabaseAnonKey) {
    return { ok: false, error: 'supabase_unconfigured' }
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (sessionErr || !token) {
    return { ok: false, error: 'unauthorized', status: 401 }
  }

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    })

    let parsed: Record<string, unknown> = {}
    try {
      parsed = (await response.json()) as Record<string, unknown>
    } catch {
      parsed = {}
    }

    if (!response.ok || parsed.ok === false) {
      return {
        ok: false,
        error: typeof parsed.error === 'string' ? parsed.error : `http_${response.status}`,
        status: response.status,
      }
    }

    return { ok: true, ...(parsed as T) }
  } catch {
    return { ok: false, error: 'network_error' }
  }
}

export function invokeGameAction<T = Record<string, unknown>>(payload: Record<string, unknown>) {
  return callEdgeFunction<T>('game-action', payload)
}

export function invokeMigrateGuest(state: GameState, force = false) {
  return callEdgeFunction<{ migrated?: boolean }>('migrate-guest', { state, force })
}

export async function fetchCloudState(
  userId: string,
  localCandidate?: GameState
): Promise<{ state: GameState; hasProgress: boolean; error?: string }> {
  if (!supabase) {
    return { state: { ...initialState }, hasProgress: false, error: 'supabase_unconfigured' }
  }

  // Ensure starter rows exist (also covers accounts created before migrations)
  const ensure = await invokeGameAction({ action: 'ensure_profile' })
  if (!ensure.ok && ensure.error !== 'network_error') {
    // Fallback check: try direct select in case Edge Functions aren't deployed yet
  }

  const [profileRes, progressRes, missionsRes, battlesRes, invRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('user_id, character_name, appearance, outfit, xp, coins, current_day, passes')
      .eq('user_id', userId)
      .maybeSingle<ProfileRow>(),
    supabase
      .from('daily_progress')
      .select('day, status')
      .eq('user_id', userId)
      .returns<DailyProgressRow[]>(),
    supabase
      .from('missions')
      .select('id, day, mission_type, distraction_type, status')
      .eq('user_id', userId)
      .returns<MissionRow[]>(),
    supabase
      .from('battle_results')
      .select('mission_id, won, score')
      .eq('user_id', userId)
      .eq('won', true)
      .returns<BattleResultRow[]>(),
    supabase
      .from('player_inventory')
      .select('item_id, quantity')
      .eq('user_id', userId)
      .returns<InventoryRow[]>(),
  ])

  const firstError =
    profileRes.error || progressRes.error || missionsRes.error || battlesRes.error || invRes.error
  if (firstError) {
    return { state: { ...initialState }, hasProgress: false, error: firstError.message }
  }

  const profile = profileRes.data
  const dailyRows = progressRes.data ?? []
  const missionRows = missionsRes.data ?? []
  const battleRows = battlesRes.data ?? []
  const inventoryRows = invRes.data ?? []

  const day = Math.min(21, Math.max(1, profile?.current_day ?? 1))
  const name = profile?.character_name ?? ''
  const rawSkin = Number(profile?.appearance?.skin ?? 0)
  const skin = Number.isInteger(rawSkin) && rawSkin >= 0 && rawSkin <= 2 ? rawSkin : 0
  const outfit: Outfit =
    profile?.outfit && VALID_OUTFITS.has(profile.outfit) ? profile.outfit : 'Wayfarer'
  const xp = Math.max(0, profile?.xp ?? 0)
  const coins = Math.max(0, profile?.coins ?? 0)

  const daysDone = dailyRows
    .filter((r) => r.status === 'completed')
    .map((r) => r.day)
    .sort((a, b) => a - b)

  // Reconstruct owned outfits (starters always included)
  const ownedSet = new Set<Outfit>(starterOutfits)
  const inventory: Record<Potion, number> = { Focus: 0, Shield: 0, Energy: 0 }

  for (const row of inventoryRows) {
    if (row.item_id.startsWith('outfit:') && row.quantity > 0) {
      const candidate = row.item_id.slice('outfit:'.length) as Outfit
      if (VALID_OUTFITS.has(candidate)) ownedSet.add(candidate)
    } else if (row.item_id.startsWith('potion:')) {
      const pName = row.item_id.slice('potion:'.length) as Potion
      if (potions.some((p) => p.name === pName)) {
        inventory[pName] = Math.max(0, row.quantity)
      }
    }
  }

  // Map mission catalog indices
  const missionIndexByName = new Map<string, number>(missions.map((m, idx) => [m.name, idx]))
  const distractionIndexByName = new Map<string, number>(
    distractions.map((d, idx) => [d, idx])
  )

  const currentMissions = missionRows.filter((m) => m.day === day)
  const selected: number[] = []
  const assignments: Record<number, number> = {}
  const completed: number[] = []

  for (const m of currentMissions) {
    const idx = missionIndexByName.get(m.mission_type)
    if (idx === undefined) continue
    selected.push(idx)
    if (m.distraction_type) {
      const dIdx = distractionIndexByName.get(m.distraction_type)
      if (dIdx !== undefined) assignments[idx] = dIdx
    }
    if (m.status === 'completed') completed.push(idx)
  }
  selected.sort((a, b) => a - b)
  completed.sort((a, b) => a - b)

  // Reconstruct personal best clear times per mission index
  const missionById = new Map<string, MissionRow>(missionRows.map((m) => [m.id, m]))
  const best: Record<string, number> = {}
  for (const br of battleRows) {
    const m = missionById.get(br.mission_id)
    if (!m) continue
    const idx = missionIndexByName.get(m.mission_type)
    if (idx === undefined) continue
    const key = String(idx)
    best[key] = best[key] === undefined ? br.score : Math.min(best[key], br.score)
  }

  // Derive current phase cleanly
  const wonMission = currentMissions.find((m) => m.status === 'won')
  const wonIndex = wonMission ? missionIndexByName.get(wonMission.mission_type) : undefined
  const dayFinished = daysDone.includes(day)

  let phase: Phase
  let active = 0
  let timerEnd: number | null = null
  let timerRemaining = 25 * 60
  let timerRunning = false
  let lastTime = 0

  if (!name.trim()) {
    phase = 'hero'
  } else if (dayFinished) {
    phase = 'finished'
  } else if (selected.length === 0) {
    phase = 'missions'
  } else if (!selected.every((i) => assignments[i] !== undefined)) {
    phase = 'distractions'
  } else if (wonIndex !== undefined) {
    phase = 'focus'
    active = wonIndex
    if (
      localCandidate &&
      localCandidate.day === day &&
      localCandidate.active === wonIndex &&
      localCandidate.phase === 'focus'
    ) {
      timerEnd = localCandidate.timerEnd
      timerRemaining = localCandidate.timerRemaining
      timerRunning = localCandidate.timerRunning
      lastTime = localCandidate.lastTime
    } else if (best[String(wonIndex)] !== undefined) {
      lastTime = best[String(wonIndex)]
    }
  } else if (completed.length === selected.length) {
    phase = 'finished'
  } else {
    phase = 'distractions'
  }

  const owned = Array.from(ownedSet)
  const hasProgress = Boolean(
    name.trim() ||
      xp > 0 ||
      coins > 0 ||
      day > 1 ||
      daysDone.length > 0 ||
      missionRows.length > 0 ||
      owned.some((o) => !starterOutfits.includes(o)) ||
      Object.values(inventory).some((q) => q > 0) ||
      (profile?.passes?.length ?? 0) > 0
  )

  return {
    hasProgress,
    state: {
      ...initialState,
      phase,
      name,
      skin,
      outfit,
      day,
      selected,
      assignments,
      completed,
      active,
      xp,
      coins,
      owned,
      inventory,
      best,
      timerEnd,
      timerRemaining,
      timerRunning,
      lastTime,
      daysDone,
    },
  }
}

export async function syncHeroProfile(
  userId: string,
  state: Pick<GameState, 'name' | 'skin' | 'outfit'>
): Promise<ActionResult> {
  if (!supabase) return { ok: false, error: 'supabase_unconfigured' }

  const { error } = await supabase
    .from('profiles')
    .update({
      character_name: state.name.trim().slice(0, 24),
      appearance: { skin: state.skin },
      outfit: state.outfit,
    })
    .eq('user_id', userId)

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function syncDayMissions(
  userId: string,
  day: number,
  selected: number[],
  assignments: Record<number, number>
): Promise<ActionResult> {
  if (!supabase) return { ok: false, error: 'supabase_unconfigured' }

  const { data: existing, error: fetchErr } = await supabase
    .from('missions')
    .select('id, mission_type, status')
    .eq('user_id', userId)
    .eq('day', day)
    .returns<Pick<MissionRow, 'id' | 'mission_type' | 'status'>[]>()

  if (fetchErr) return { ok: false, error: fetchErr.message }

  const existingByType = new Map((existing ?? []).map((row) => [row.mission_type, row]))
  const selectedTypes = new Set<string>(selected.map((idx) => missions[idx].name))

  const toDelete = (existing ?? [])
    .filter((row) => !selectedTypes.has(row.mission_type) && row.status !== 'completed')
    .map((row) => row.id)

  if (toDelete.length > 0) {
    const { error: delErr } = await supabase
      .from('missions')
      .delete()
      .in('id', toDelete)
      .eq('user_id', userId)
    if (delErr) return { ok: false, error: delErr.message }
  }

  for (const idx of selected) {
    const missionType = missions[idx].name
    const dIdx = assignments[idx]
    const distractionType = dIdx !== undefined ? distractions[dIdx] : null
    const prev = existingByType.get(missionType)

    if (prev?.status === 'completed') continue

    const nextStatus =
      prev?.status === 'won'
        ? 'won'
        : prev?.status === 'battling' && distractionType
          ? 'battling'
          : distractionType
            ? 'assigned'
            : 'selected'

    if (prev) {
      const { error: updErr } = await supabase
        .from('missions')
        .update({ distraction_type: distractionType, status: nextStatus })
        .eq('id', prev.id)
        .eq('user_id', userId)
      if (updErr) return { ok: false, error: updErr.message }
    } else {
      const { error: insErr } = await supabase.from('missions').insert({
        user_id: userId,
        day,
        mission_type: missionType,
        distraction_type: distractionType,
        status: nextStatus,
      })
      if (insErr) return { ok: false, error: insErr.message }
    }
  }

  return { ok: true }
}

export function deriveEarnedPasses(daysDone: number[]): string[] {
  return passes.filter((p) => daysDone.includes(p.day)).map((p) => p.name)
}
