import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'

const VALID_MISSIONS = new Set([
  'Studying',
  'Hackathon',
  'Coding',
  'Exercise',
  'Singing',
  'Dancing',
  'Reading',
  'Chess',
])

const VALID_OUTFITS = new Set([
  'Wayfarer',
  'Moonweaver',
  'Emberguard',
  'Verdant',
  'Astral',
  'Rosecrest',
])

const VALID_POTIONS = new Set(['Focus', 'Shield', 'Energy'])

function statusForError(code: string | undefined): number {
  switch (code) {
    case 'duplicate_claim':
    case 'already_owned':
      return 409
    case 'insufficient_coins':
    case 'invalid_day':
    case 'invalid_item':
    case 'invalid_outfit':
    case 'invalid_potion':
    case 'invalid_score':
    case 'distraction_not_assigned':
    case 'battle_not_won':
    case 'mission_not_found':
    case 'mission_already_completed':
    case 'outfit_not_owned':
    case 'no_potion_available':
    case 'current_day_not_completed':
    case 'adventure_already_final_day':
      return 400
    default:
      return 500
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405)
  }

  const auth = await requireAuth(req)
  if (auth instanceof Response) return auth
  const { user, admin } = auth

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400)
  }

  const action = typeof body.action === 'string' ? body.action : ''

  switch (action) {
    case 'ensure_profile': {
      const { data, error } = await admin.rpc('rpc_ensure_profile', { p_user_id: user.id })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      return jsonResponse(data)
    }

    case 'record_battle': {
      const day = Number(body.day)
      const missionType = typeof body.missionType === 'string' ? body.missionType : ''
      const won = Boolean(body.won)
      const score = Math.max(0, Math.round(Number(body.score ?? 0)))

      if (!Number.isInteger(day) || day < 1 || day > 21 || !VALID_MISSIONS.has(missionType)) {
        return jsonResponse({ ok: false, error: 'invalid_battle_payload' }, 400)
      }

      const { data, error } = await admin.rpc('rpc_record_battle', {
        p_user_id: user.id,
        p_day: day,
        p_mission_type: missionType,
        p_won: won,
        p_score: score,
      })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      if (!data?.ok) return jsonResponse(data, statusForError(data?.error))
      return jsonResponse(data)
    }

    case 'claim_reward': {
      const day = Number(body.day)
      const missionType = typeof body.missionType === 'string' ? body.missionType : ''

      if (!Number.isInteger(day) || day < 1 || day > 21 || !VALID_MISSIONS.has(missionType)) {
        return jsonResponse({ ok: false, error: 'invalid_reward_payload' }, 400)
      }

      const { data, error } = await admin.rpc('rpc_claim_mission_reward', {
        p_user_id: user.id,
        p_day: day,
        p_mission_type: missionType,
      })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      if (!data?.ok) return jsonResponse(data, statusForError(data?.error))
      return jsonResponse(data)
    }

    case 'purchase_item': {
      const itemId = typeof body.itemId === 'string' ? body.itemId : ''
      if (!itemId) {
        return jsonResponse({ ok: false, error: 'invalid_item' }, 400)
      }

      const { data, error } = await admin.rpc('rpc_purchase_item', {
        p_user_id: user.id,
        p_item_id: itemId,
      })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      if (!data?.ok) return jsonResponse(data, statusForError(data?.error))
      return jsonResponse(data)
    }

    case 'equip_outfit': {
      const outfit = typeof body.outfit === 'string' ? body.outfit : ''
      if (!VALID_OUTFITS.has(outfit)) {
        return jsonResponse({ ok: false, error: 'invalid_outfit' }, 400)
      }

      const { data, error } = await admin.rpc('rpc_equip_outfit', {
        p_user_id: user.id,
        p_outfit: outfit,
      })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      if (!data?.ok) return jsonResponse(data, statusForError(data?.error))
      return jsonResponse(data)
    }

    case 'consume_potion': {
      const potion = typeof body.potion === 'string' ? body.potion : ''
      if (!VALID_POTIONS.has(potion)) {
        return jsonResponse({ ok: false, error: 'invalid_potion' }, 400)
      }

      const { data, error } = await admin.rpc('rpc_consume_potion', {
        p_user_id: user.id,
        p_potion: potion,
      })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      if (!data?.ok) return jsonResponse(data, statusForError(data?.error))
      return jsonResponse(data)
    }

    case 'advance_day': {
      const { data, error } = await admin.rpc('rpc_advance_day', { p_user_id: user.id })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      if (!data?.ok) return jsonResponse(data, statusForError(data?.error))
      return jsonResponse(data)
    }

    case 'reset_adventure': {
      const { data, error } = await admin.rpc('rpc_reset_adventure', { p_user_id: user.id })
      if (error) return jsonResponse({ ok: false, error: error.message }, 500)
      return jsonResponse(data)
    }

    default:
      return jsonResponse({ ok: false, error: 'unknown_action' }, 400)
  }
})
