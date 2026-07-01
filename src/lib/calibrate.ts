import type { Level, Progress } from '../types'

const ORDER: Level[] = ['beginner', 'intermediate', 'advanced']

/**
 * Derive the difficulty level to serve next, from recent performance in this
 * language. This is a *transient* suggestion — the caller uses it only for the
 * next fetch and never overwrites the learner's manually chosen level with it.
 *
 * It seeds from the manual `baseline` until there's enough history, then works
 * off the level the learner was most recently served at:
 *   - consistently high (avg ≥ 88 over the last 3 same-level sessions) → one up
 *   - consistently low  (avg < 50)                                     → one down
 * Requiring the last 3 sessions to be at the *same* level provides hysteresis:
 * right after a move the window is mixed, so it settles before moving again and
 * can't ping-pong on the same scores.
 */
export function suggestLevel(progress: Progress, lang: string, baseline: Level): Level {
  const recent = progress.records.filter((r) => r.lang === lang).slice(0, 3) // newest first
  if (recent.length < 3) return baseline

  const ref = recent[0].level
  const idx = ORDER.indexOf(ref)
  if (idx === -1) return baseline

  // Only adjust when the recent window is a coherent single level.
  if (!recent.every((r) => r.level === ref)) return ref

  const avg = recent.reduce((s, r) => s + r.score, 0) / recent.length
  if (avg >= 88 && idx < ORDER.length - 1) return ORDER[idx + 1]
  if (avg < 50 && idx > 0) return ORDER[idx - 1]
  return ref
}

export const levelLabel: Record<Level, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}
