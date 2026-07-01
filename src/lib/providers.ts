/**
 * Provider-agnostic AI layer. LinguaRead is bring-your-own-key and calls the
 * provider directly from the browser, so this speaks each provider's HTTP API
 * over `fetch` (no per-provider SDKs). Add a provider by extending `Provider`,
 * `PROVIDERS`, and the dispatch in `chatText`.
 *
 * Note: browser-direct calls depend on the provider allowing CORS. Anthropic,
 * OpenAI, Groq and Gemini do; a locked-down "OpenAI-compatible" endpoint may
 * not, in which case route through a small proxy (see functions/review.js).
 */

export type Provider = 'anthropic' | 'openai' | 'groq' | 'gemini' | 'compatible'

export interface AIConfig {
  provider: Provider
  model: string
  apiKey: string
  /** Base URL for the 'compatible' provider (OpenAI-style /chat/completions). */
  baseUrl: string
}

interface ProviderMeta {
  label: string
  defaultModel: string
  keyHint: string
  keyUrl: string
  needsBaseUrl: boolean
  /** Free-text nudge shown under the model field. */
  note: string
}

export const PROVIDER_ORDER: Provider[] = ['anthropic', 'openai', 'groq', 'gemini', 'compatible']

export const PROVIDERS: Record<Provider, ProviderMeta> = {
  anthropic: {
    label: 'Anthropic (Claude)',
    defaultModel: 'claude-opus-4-8',
    keyHint: 'sk-ant-…',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    needsBaseUrl: false,
    note: 'e.g. claude-opus-4-8, claude-sonnet-5, claude-haiku-4-5',
  },
  openai: {
    label: 'OpenAI (ChatGPT)',
    defaultModel: 'gpt-4o',
    keyHint: 'sk-…',
    keyUrl: 'https://platform.openai.com/api-keys',
    needsBaseUrl: false,
    note: 'Any chat model that supports JSON output, e.g. gpt-4o.',
  },
  groq: {
    label: 'Groq',
    defaultModel: 'llama-3.3-70b-versatile',
    keyHint: 'gsk_…',
    keyUrl: 'https://console.groq.com/keys',
    needsBaseUrl: false,
    note: 'e.g. llama-3.3-70b-versatile — pick a current Groq model.',
  },
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-1.5-flash',
    keyHint: 'AIza…',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    needsBaseUrl: false,
    note: 'e.g. gemini-1.5-flash / gemini-1.5-pro — use a current name.',
  },
  compatible: {
    label: 'OpenAI-compatible (custom)',
    defaultModel: '',
    keyHint: 'your key',
    keyUrl: '',
    needsBaseUrl: true,
    note: 'Any OpenAI-style endpoint (OpenRouter, Together, local, …).',
  },
}

export interface ChatOptions {
  system: string
  user: string
  /** Ask the provider for JSON output (json_object / responseMimeType / schema). */
  json?: boolean
  /** Anthropic structured-output schema (ignored by other providers). */
  schema?: unknown
  maxTokens?: number
}

/** Config plus the optional Anthropic proxy (kept in prefs, not AIConfig). */
export type CallConfig = AIConfig & { proxyUrl?: string }

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  let res: Response
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
  } catch {
    throw new Error('Network error reaching the AI provider. Check your connection (or CORS/proxy).')
  }
  const text = await res.text()
  if (!res.ok) {
    let msg = text
    try {
      const j = JSON.parse(text)
      msg = j?.error?.message ?? (typeof j?.error === 'string' ? j.error : j?.message) ?? text
    } catch {
      /* keep raw text */
    }
    if (res.status === 401 || res.status === 403) throw new Error('Your API key was rejected. Check it in Settings.')
    if (res.status === 429) throw new Error('Rate limited by the provider — wait a moment and try again.')
    if (res.status === 404) throw new Error(`Not found (404) — check the model name and base URL. ${String(msg).slice(0, 120)}`)
    throw new Error(`Provider error (${res.status}): ${String(msg).slice(0, 160)}`)
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('The provider returned an unexpected (non-JSON) response.')
  }
}

/** Call the configured provider and return the assistant's text content. */
export async function chatText(opts: ChatOptions, config: CallConfig): Promise<string> {
  const { provider, model, apiKey } = config
  const maxTokens = opts.maxTokens ?? (provider === 'anthropic' ? 16000 : 4096)

  if (provider === 'anthropic') {
    const body: any = {
      model,
      max_tokens: maxTokens,
      system: opts.system,
      messages: [{ role: 'user', content: opts.user }],
    }
    if (opts.json && opts.schema) {
      body.thinking = { type: 'adaptive' }
      body.output_config = { format: { type: 'json_schema', schema: opts.schema }, effort: 'medium' }
    }
    const useProxy = !!config.proxyUrl
    const url = useProxy ? (config.proxyUrl as string) : 'https://api.anthropic.com/v1/messages'
    const headers: Record<string, string> = useProxy
      ? { 'content-type': 'application/json' }
      : {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        }
    const data = await postJson(url, headers, body)
    if (data.stop_reason === 'refusal') throw new Error('The model declined this request. Try a different article.')
    if (data.stop_reason === 'max_tokens') throw new Error('The response was cut off before it finished. Try again.')
    const block = (data.content ?? []).find((b: any) => b.type === 'text')
    if (!block?.text) throw new Error('The model returned no text. Try again.')
    return block.text as string
  }

  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const body = {
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: [{ role: 'user', parts: [{ text: opts.user }] }],
      generationConfig: {
        responseMimeType: opts.json ? 'application/json' : 'text/plain',
        maxOutputTokens: maxTokens,
      },
    }
    const data = await postJson(url, { 'content-type': 'application/json' }, body)
    const cand = data.candidates?.[0]
    const parts = cand?.content?.parts ?? []
    const text = parts.map((p: any) => p?.text ?? '').join('')
    if (!text) {
      if (cand?.finishReason && cand.finishReason !== 'STOP') throw new Error(`Gemini stopped: ${cand.finishReason}.`)
      throw new Error('Gemini returned no text. Try again.')
    }
    return text
  }

  // openai | groq | compatible — all OpenAI /chat/completions shaped.
  const base =
    provider === 'openai'
      ? 'https://api.openai.com/v1'
      : provider === 'groq'
        ? 'https://api.groq.com/openai/v1'
        : (config.baseUrl || '').replace(/\/+$/, '')
  if (!base) throw new Error('Set the base URL for the custom provider in Settings.')

  const body: any = {
    model,
    messages: [
      { role: 'system', content: opts.system },
      { role: 'user', content: opts.user },
    ],
    max_tokens: maxTokens,
  }
  if (opts.json) body.response_format = { type: 'json_object' }

  const data = await postJson(`${base}/chat/completions`, { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }, body)
  const text = data.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text) throw new Error('The provider returned no message. Try a different model.')
  return text
}

/** Best-effort parse of a JSON object from model text (handles code fences). */
export function extractJson(text: string): any {
  let t = text.trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  try {
    return JSON.parse(t)
  } catch {
    /* fall through to brace slicing */
  }
  const first = t.indexOf('{')
  const last = t.lastIndexOf('}')
  if (first !== -1 && last > first) {
    try {
      return JSON.parse(t.slice(first, last + 1))
    } catch {
      /* fall through */
    }
  }
  throw new Error('Could not parse the AI response as JSON. Try again.')
}
