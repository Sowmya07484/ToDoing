import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'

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

  let body: { state?: unknown; force?: boolean }
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400)
  }

  if (!body.state || typeof body.state !== 'object') {
    return jsonResponse({ ok: false, error: 'missing_state' }, 400)
  }

  const { data, error } = await admin.rpc('rpc_migrate_guest_state', {
    p_user_id: user.id,
    p_payload: body.state,
    p_force: Boolean(body.force),
  })

  if (error) {
    return jsonResponse({ ok: false, error: error.message }, 500)
  }

  if (!data?.ok) {
    const status = data?.error === 'remote_exists' ? 409 : 400
    return jsonResponse(data, status)
  }

  return jsonResponse(data)
})
