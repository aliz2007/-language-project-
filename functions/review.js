/**
 * Optional review proxy for LinguaRead — reference implementation.
 *
 * The app is frontend-only by default (each user pastes their own Anthropic API
 * key). For a *shared* deployment where you don't want every visitor to bring a
 * key, deploy this thin proxy and set its URL in the app's Settings → "Review
 * proxy". The browser POSTs the already-built request params here; the proxy
 * validates them, injects the API key (from an env var, never shipped to the
 * client) and forwards to Anthropic. The API key never touches the browser.
 *
 * ── Cloudflare Pages Functions ──────────────────────────────────────────────
 * This file lives at `functions/review.js`, so it serves `POST /review`.
 * Set the `ANTHROPIC_API_KEY` secret in your Pages project. Optionally set
 * `ALLOWED_ORIGIN` to your site's origin to lock down CORS. No build step.
 *
 * ── Vercel / Netlify ────────────────────────────────────────────────────────
 * Adapt the handler: read the JSON body, run the same validation, forward to
 * Anthropic with the same headers, and return the JSON response.
 *
 * ── Abuse hardening ─────────────────────────────────────────────────────────
 * Because this relays to a key-bearing endpoint, it constrains what callers can
 * request: only an allowlisted model, and a capped max_tokens. It does NOT do
 * auth or rate limiting — for a public deployment, add your own (a per-IP limit,
 * a shared secret header, Cloudflare Turnstile, etc.) and set ALLOWED_ORIGIN.
 */

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const ANTHROPIC_VERSION = '2023-06-01'
const ALLOWED_MODELS = new Set(['claude-opus-4-8'])
const MAX_TOKENS_CAP = 16000

function cors(env) {
  return {
    'Access-Control-Allow-Origin': env?.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
  }
}

export function onRequestOptions({ env }) {
  return new Response(null, { status: 204, headers: cors(env) })
}

export async function onRequestPost({ request, env }) {
  const apiKey = env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return json(env, { error: 'Proxy misconfigured: ANTHROPIC_API_KEY is not set.' }, 500)
  }

  let params
  try {
    params = await request.json()
  } catch {
    return json(env, { error: 'Invalid JSON body.' }, 400)
  }

  if (!params || typeof params !== 'object' || !Array.isArray(params.messages)) {
    return json(env, { error: 'Malformed request.' }, 400)
  }
  if (!ALLOWED_MODELS.has(params.model)) {
    return json(env, { error: `Model not allowed. Allowed: ${[...ALLOWED_MODELS].join(', ')}` }, 400)
  }
  if (typeof params.max_tokens === 'number' && params.max_tokens > MAX_TOKENS_CAP) {
    params.max_tokens = MAX_TOKENS_CAP
  }

  let upstream
  try {
    upstream = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify(params),
    })
  } catch (err) {
    return json(env, { error: `Could not reach Anthropic: ${err?.message ?? 'unknown error'}` }, 502)
  }

  const text = await upstream.text()
  return new Response(text, {
    status: upstream.status,
    headers: { 'content-type': 'application/json', ...cors(env) },
  })
}

function json(env, body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...cors(env) },
  })
}
