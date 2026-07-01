import type { Feedback, Mistake, MistakeCategory, Progress, SavedArticle, SessionRecord } from '../types'
import { PROVIDERS, PROVIDER_ORDER, type AIConfig, type Provider } from './providers'

const KEY_API = 'lingua.apiKey' // legacy single Anthropic key (migrated to KEY_AI)
const KEY_AI = 'lingua.ai'
const KEY_PROGRESS = 'lingua.progress'
const KEY_PREFS = 'lingua.prefs'
const KEY_MISTAKES = 'lingua.mistakes'
const KEY_SAVED = 'lingua.saved'

export interface Prefs {
  lang: string
  level: 'beginner' | 'intermediate' | 'advanced'
  mode: 'speak' | 'type'
  /** Nudge the difficulty level up/down based on recent scores. */
  autoCalibrate: boolean
  /** Optional proxy endpoint that holds the API key server-side (Anthropic). */
  proxyUrl: string
}

// ── AI provider config ───────────────────────────────────────────────────────

function defaultAIConfig(): AIConfig {
  // Migrate the legacy single Anthropic key, or a build-time key, to the new shape.
  const legacy = localStorage.getItem(KEY_API) ?? (import.meta.env.VITE_ANTHROPIC_API_KEY as string) ?? ''
  return { provider: 'anthropic', model: PROVIDERS.anthropic.defaultModel, apiKey: legacy, baseUrl: '' }
}

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(KEY_AI)
    if (!raw) return defaultAIConfig()
    const parsed = JSON.parse(raw) as Partial<AIConfig>
    const provider: Provider = PROVIDER_ORDER.includes(parsed.provider as Provider)
      ? (parsed.provider as Provider)
      : 'anthropic'
    return {
      provider,
      model: typeof parsed.model === 'string' && parsed.model ? parsed.model : PROVIDERS[provider].defaultModel,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
    }
  } catch {
    return defaultAIConfig()
  }
}

export function saveAIConfig(config: AIConfig) {
  localStorage.setItem(KEY_AI, JSON.stringify({ ...config, apiKey: config.apiKey.trim(), baseUrl: config.baseUrl.trim() }))
}

const LEVEL_VALUES: Prefs['level'][] = ['beginner', 'intermediate', 'advanced']
const MODE_VALUES: Prefs['mode'][] = ['speak', 'type']

export function loadPrefs(): Prefs | null {
  try {
    const raw = localStorage.getItem(KEY_PREFS)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Prefs>
    if (!parsed || typeof parsed !== 'object') return null
    // Migrate field-by-field with defaults + enum validation, so a partial or
    // corrupt shape never discards the whole thing (or feeds junk downstream).
    return {
      lang: typeof parsed.lang === 'string' && parsed.lang ? parsed.lang : 'es',
      level: LEVEL_VALUES.includes(parsed.level as Prefs['level']) ? (parsed.level as Prefs['level']) : 'intermediate',
      mode: MODE_VALUES.includes(parsed.mode as Prefs['mode']) ? (parsed.mode as Prefs['mode']) : 'speak',
      autoCalibrate: parsed.autoCalibrate ?? false,
      proxyUrl: typeof parsed.proxyUrl === 'string' ? parsed.proxyUrl : '',
    }
  } catch {
    return null
  }
}

export function savePrefs(prefs: Prefs) {
  localStorage.setItem(KEY_PREFS, JSON.stringify(prefs))
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY_PROGRESS)
    if (!raw) return { records: [] }
    const parsed = JSON.parse(raw) as Progress
    return { records: Array.isArray(parsed.records) ? parsed.records : [] }
  } catch {
    return { records: [] }
  }
}

export function addRecord(record: SessionRecord): Progress {
  const progress = loadProgress()
  progress.records.unshift(record)
  // Keep history bounded.
  progress.records = progress.records.slice(0, 200)
  localStorage.setItem(KEY_PROGRESS, JSON.stringify(progress))
  return progress
}

export function clearProgress() {
  localStorage.removeItem(KEY_PROGRESS)
}

// ── Spaced repetition of mistakes ────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000

const MISTAKE_CATEGORIES: MistakeCategory[] = ['grammar', 'syntax', 'vocabulary']

/** Repair a stored card so the SM-2 arithmetic never produces NaN. */
function normalizeMistake(m: any): Mistake | null {
  if (!m || typeof m.id !== 'string') return null
  const now = Date.now()
  return {
    id: m.id,
    lang: typeof m.lang === 'string' ? m.lang : 'es',
    category: MISTAKE_CATEGORIES.includes(m.category) ? m.category : 'grammar',
    excerpt: typeof m.excerpt === 'string' ? m.excerpt : '',
    issue: typeof m.issue === 'string' ? m.issue : '',
    correction: typeof m.correction === 'string' ? m.correction : '',
    articleTitle: typeof m.articleTitle === 'string' ? m.articleTitle : '',
    created: Number.isFinite(m.created) ? m.created : now,
    dueAt: Number.isFinite(m.dueAt) ? m.dueAt : now,
    interval: Number.isFinite(m.interval) ? m.interval : 0,
    ease: Number.isFinite(m.ease) ? m.ease : 2.3,
    reps: Number.isFinite(m.reps) ? m.reps : 0,
    lapses: Number.isFinite(m.lapses) ? m.lapses : 0,
    lastReviewed: Number.isFinite(m.lastReviewed) ? m.lastReviewed : undefined,
  }
}

export function loadMistakes(): Mistake[] {
  try {
    const raw = localStorage.getItem(KEY_MISTAKES)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeMistake).filter((m): m is Mistake => m !== null)
  } catch {
    return []
  }
}

function saveMistakes(mistakes: Mistake[]) {
  // Keep the deck bounded so localStorage never overflows.
  localStorage.setItem(KEY_MISTAKES, JSON.stringify(mistakes.slice(0, 500)))
}

/** Dedup on excerpt AND correction, so the same phrase corrected two different
 * ways (e.g. wrong for different reasons in different articles) stays as two cards. */
function mistakeKey(lang: string, category: string, excerpt: string, correction: string): string {
  return `${lang}::${category}::${excerpt.trim().toLowerCase()}::${correction.trim().toLowerCase()}`
}

/**
 * Turn a review's flagged mistakes into spaced-repetition cards. New cards are
 * due immediately; duplicates of an existing card are skipped.
 */
export function captureMistakes(
  lang: string,
  articleTitle: string,
  feedback: Feedback,
  now: number,
): Mistake[] {
  const existing = loadMistakes()
  const seen = new Set(existing.map((m) => mistakeKey(m.lang, m.category, m.excerpt, m.correction)))

  const fresh: Mistake[] = []
  for (const category of MISTAKE_CATEGORIES) {
    for (const item of feedback[category]) {
      const excerpt = (item.excerpt ?? '').trim()
      if (!excerpt) continue
      const key = mistakeKey(lang, category, excerpt, item.correction ?? '')
      if (seen.has(key)) continue
      seen.add(key)
      fresh.push({
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        lang,
        category,
        excerpt,
        issue: item.issue ?? '',
        correction: item.correction ?? '',
        articleTitle,
        created: now,
        dueAt: now,
        interval: 0,
        ease: 2.3,
        reps: 0,
        lapses: 0,
      })
    }
  }

  if (fresh.length) saveMistakes([...fresh, ...existing])
  return fresh
}

/** Mistakes whose review is due (or a small random sample if none are due). */
export function dueMistakes(now: number, lang?: string): Mistake[] {
  return loadMistakes()
    .filter((m) => (lang ? m.lang === lang : true) && m.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt)
}

/** Update a card's schedule after a review. */
export function reviewMistake(id: string, remembered: boolean, now: number): Mistake[] {
  const mistakes = loadMistakes()
  const card = mistakes.find((m) => m.id === id)
  if (card) {
    if (remembered) {
      card.reps += 1
      card.ease = Math.min(2.8, card.ease + 0.1)
      card.interval = card.reps <= 1 ? 1 : card.reps === 2 ? 3 : Math.round(card.interval * card.ease)
    } else {
      card.reps = 0
      card.lapses += 1
      card.ease = Math.max(1.3, card.ease - 0.2)
      card.interval = 1
    }
    card.lastReviewed = now
    card.dueAt = now + card.interval * DAY
    saveMistakes(mistakes)
  }
  return mistakes
}

export function clearMistakes() {
  localStorage.removeItem(KEY_MISTAKES)
}

// ── Saved articles ───────────────────────────────────────────────────────────

export function loadSaved(): SavedArticle[] {
  try {
    const raw = localStorage.getItem(KEY_SAVED)
    if (!raw) return []
    const parsed = JSON.parse(raw) as SavedArticle[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** Save an article for later; returns the updated list (deduped by URL). */
export function saveArticle(saved: SavedArticle): SavedArticle[] {
  const list = loadSaved().filter((s) => s.article.url !== saved.article.url)
  list.unshift(saved)
  const bounded = list.slice(0, 100)
  localStorage.setItem(KEY_SAVED, JSON.stringify(bounded))
  return bounded
}

export function removeSaved(id: string): SavedArticle[] {
  const list = loadSaved().filter((s) => s.id !== id)
  localStorage.setItem(KEY_SAVED, JSON.stringify(list))
  return list
}

export function isSaved(url: string): boolean {
  return loadSaved().some((s) => s.article.url === url)
}

export function clearSaved() {
  localStorage.removeItem(KEY_SAVED)
}
