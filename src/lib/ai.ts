import type { Article, Feedback, InputMode, Mistake } from '../types'
import { languageByCode } from '../data/languages'
import { chatText, extractJson, type CallConfig } from './providers'

const ITEM_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    excerpt: { type: 'string', description: "The learner's exact words being corrected (in the target language)." },
    issue: { type: 'string', description: 'A short explanation of the mistake, in English.' },
    correction: { type: 'string', description: 'The corrected version, in the target language.' },
  },
  required: ['excerpt', 'issue', 'correction'],
} as const

const FEEDBACK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    score: { type: 'integer', description: 'Overall mastery for this attempt, 0–100.' },
    comprehension: { type: 'integer', description: 'How accurately the learner understood the article, 0–100.' },
    summary: { type: 'string', description: 'One-line verdict in English.' },
    grammar: { type: 'array', items: ITEM_SCHEMA },
    syntax: { type: 'array', items: ITEM_SCHEMA },
    vocabulary: { type: 'array', items: ITEM_SCHEMA },
    pronunciation: {
      type: 'array',
      items: { type: 'string' },
      description: 'Pronunciation notes. Empty if the learner typed instead of speaking.',
    },
    strengths: { type: 'array', items: { type: 'string' }, description: 'A few things the learner did well, in English.' },
    review: { type: 'string', description: 'A warm, encouraging 3–5 sentence review in English.' },
  },
  required: ['score', 'comprehension', 'summary', 'grammar', 'syntax', 'vocabulary', 'pronunciation', 'strengths', 'review'],
} as const

const SHAPE_HINT =
  'Respond with ONLY a JSON object — no prose, no markdown code fences — with exactly these keys: ' +
  'score (integer 0-100), comprehension (integer 0-100), summary (string), ' +
  'grammar, syntax, vocabulary (each an array of {"excerpt","issue","correction"} objects), ' +
  'pronunciation (array of strings), strengths (array of strings), review (string).'

export interface ReviewInput {
  article: Article
  explanation: string
  mode: InputMode
  /** Average speech-recognition confidence (0–1), when spoken. */
  speechConfidence?: number
  /** Recurring past mistakes to check for recurrence (spaced repetition). */
  watchMistakes?: Mistake[]
  /** If the learner gave up and explained in another language, its English name. */
  explainLangName?: string
  /** If the learner used the per-word hover help to understand the article. */
  usedWordHelp?: boolean
}

function buildSystemPrompt(target: string, explainInName: string | null, usedWordHelp: boolean): string {
  const lines = [
    `You are an expert, warm and encouraging ${target} tutor.`,
    `A learner has read an article in ${target} and is now explaining what they understood.`,
    `Evaluate two things:`,
    `1. COMPREHENSION — did their explanation accurately capture what the article is actually about? Reward genuine understanding; gently flag misunderstandings or invented facts.`,
    `2. LANGUAGE QUALITY of their ${target} — grammar, syntax/word-order, and vocabulary/word-choice.`,
    ``,
    `Rules:`,
    `- Write all explanations, the summary, strengths and the review in ENGLISH so the learner can follow.`,
    `- "excerpt" and "correction" must be in ${target}.`,
    `- Only list real mistakes. If a category has none, return an empty array. Do not pad with trivial nitpicks.`,
    `- Be specific and actionable. Quote the learner's actual words in each excerpt.`,
    `- Pronunciation: you only receive a text transcription of speech, not audio. When they spoke, infer LIKELY pronunciation difficulties from transcription slips, false cognates, or commonly mispronounced words, framed as "likely". When they typed, return an empty pronunciation array.`,
    `- Scores: comprehension reflects understanding; overall score blends comprehension with language accuracy. Be fair but honest.`,
    `- Tone: supportive and motivating. End the review with a concrete next step.`,
  ]

  if (explainInName) {
    lines.push(
      ``,
      `IMPORTANT — ASSISTED ATTEMPT: The learner found it too hard and chose to explain in ${explainInName} instead of ${target}.`,
      `- Assess only their COMPREHENSION of the article. Return EMPTY arrays for grammar, syntax, vocabulary and pronunciation, since they did not produce ${target}.`,
      `- Because they did not practise ${target}, the overall score must be capped at 60 to reflect an assisted attempt.`,
      `- In the review, kindly acknowledge this was an assisted attempt and encourage them to try explaining in ${target} next time.`,
    )
  } else if (usedWordHelp) {
    lines.push(
      ``,
      `NOTE — ASSISTED ATTEMPT: The learner used per-word help to understand the article. Still grade their ${target} normally, but reduce the overall score by roughly 15–25 points to reflect that they needed help understanding, and mention this gently in the review.`,
    )
  }

  lines.push(``, SHAPE_HINT)
  return lines.join('\n')
}

function buildUserPrompt(input: ReviewInput, target: string, explainInName: string | null): string {
  const { article, explanation, mode, speechConfidence, watchMistakes } = input
  const conf =
    mode === 'speak' && typeof speechConfidence === 'number'
      ? `\nSpeech-recognition average confidence: ${(speechConfidence * 100).toFixed(0)}% (lower can indicate unclear pronunciation, but may also be background noise or accent — weigh it cautiously).`
      : ''

  const watch =
    watchMistakes && watchMistakes.length
      ? [
          ``,
          `The learner has made these mistakes before. If any RECUR in this explanation, flag them again:`,
          ...watchMistakes.slice(0, 8).map((m) => `- (${m.category}) "${m.excerpt}" → "${m.correction}"`),
        ].join('\n')
      : ''

  const explLang = explainInName ?? target

  return [
    `THE ARTICLE (in ${target}), titled "${article.title}":`,
    `"""`,
    article.extract,
    `"""`,
    ``,
    `The learner ${mode === 'speak' ? 'SPOKE' : 'TYPED'} their explanation, in ${explLang}.${conf}`,
    watch,
    ``,
    `THE LEARNER'S EXPLANATION (in ${explLang}):`,
    `"""`,
    explanation,
    `"""`,
    ``,
    `Evaluate it now.`,
  ].join('\n')
}

/** Call the configured AI provider for a real review. Throws a friendly Error. */
export async function reviewWithAI(input: ReviewInput, config: CallConfig): Promise<Feedback> {
  const target = languageByCode(input.article.lang).name
  const explainInName = input.explainLangName && input.explainLangName !== target ? input.explainLangName : null
  const system = buildSystemPrompt(target, explainInName, !!input.usedWordHelp)
  const user = buildUserPrompt(input, target, explainInName)

  const text = await chatText({ system, user, json: true, schema: FEEDBACK_SCHEMA }, config)
  let parsed: Feedback
  try {
    parsed = extractJson(text) as Feedback
  } catch {
    throw new Error('Could not parse the feedback. Try again.')
  }
  return normalize(parsed)
}

/** Short English gloss of a word/phrase, for the hover word-help mode. */
export async function glossWord(word: string, articleLang: string, config: CallConfig): Promise<string> {
  const langName = languageByCode(articleLang).name
  const system = `You are a concise ${langName}→English dictionary. Give only the meaning, no preamble.`
  const user = `Give the English meaning of this ${langName} word or phrase in at most ~12 words. If it is a proper name or has no dictionary meaning, say so briefly. Word: "${word}"`
  const text = await chatText({ system, user, json: false, maxTokens: 160 }, config)
  return text.trim().replace(/^["']|["']$/g, '')
}

/** Clamp/repair a Feedback object so the UI never sees junk. */
function normalize(f: Feedback): Feedback {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)))
  const arr = <T,>(v: T[] | undefined) => (Array.isArray(v) ? v : [])
  return {
    score: clamp(f.score),
    comprehension: clamp(f.comprehension),
    summary: f.summary ?? '',
    grammar: arr(f.grammar),
    syntax: arr(f.syntax),
    vocabulary: arr(f.vocabulary),
    pronunciation: arr(f.pronunciation),
    strengths: arr(f.strengths),
    review: f.review ?? '',
  }
}

/**
 * Offline demo review used when no provider is configured, so the whole flow is
 * usable with zero setup. It is heuristic — not a real language assessment.
 */
export function mockReview(input: ReviewInput): Feedback {
  const words = input.explanation.trim().split(/\s+/).filter(Boolean)
  const wordCount = words.length
  const effort = Math.min(100, 35 + wordCount * 2)
  const comprehension = Math.min(96, 45 + wordCount)
  const target = languageByCode(input.article.lang).name
  const assistedLang = input.explainLangName && input.explainLangName !== target
  let score = Math.round((effort + comprehension) / 2)
  if (assistedLang) score = Math.min(score, 60)
  else if (input.usedWordHelp) score = Math.max(0, score - 20)

  const pronunciation =
    input.mode === 'speak' && !assistedLang
      ? [
          'Demo mode can’t analyse audio. With a real API key, the AI flags words you likely mispronounced based on the transcription.',
        ]
      : []

  const assistedNote = assistedLang
    ? ` You explained in ${input.explainLangName} instead of ${target}, so this is an assisted attempt and scores lower.`
    : input.usedWordHelp
      ? ' You used word help to understand the article, so this assisted attempt scores a bit lower.'
      : ''

  return {
    score,
    comprehension,
    summary:
      wordCount < 8
        ? 'A short attempt — add an AI key and write a bit more for a real review.'
        : 'Solid effort. Add an AI key in Settings for a genuine, detailed review.',
    grammar: [],
    syntax: [],
    vocabulary: [],
    pronunciation,
    strengths: [
      wordCount >= 8 ? 'You explained the article in your own words — exactly the right exercise.' : 'You gave it a go!',
    ],
    review:
      `This is demo feedback generated locally — it can’t actually assess your ${target}.${assistedNote} ` +
      `You wrote ${wordCount} word${wordCount === 1 ? '' : 's'}. ` +
      `Open Settings and add an AI key (Anthropic, OpenAI, Groq or Gemini) to unlock real feedback with corrections and an honest score.`,
  }
}
