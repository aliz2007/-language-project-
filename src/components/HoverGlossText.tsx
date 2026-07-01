import { useRef, useState } from 'react'

interface Token {
  t: string
  word: boolean
}

const CJK = /[぀-ヿ㐀-鿿豈-﫿ｦ-ﾟ]/

/** Split into whitespace / word / punctuation tokens; CJK is split per-character. */
function tokenize(text: string): Token[] {
  const out: Token[] = []
  for (const part of text.split(/(\s+)/)) {
    if (part === '') continue
    if (/^\s+$/.test(part)) {
      out.push({ t: part, word: false })
      continue
    }
    const sub = part.match(new RegExp(`${CJK.source}|(?:(?!${CJK.source}).)+`, 'g')) ?? [part]
    for (const s of sub) out.push({ t: s, word: /[\p{L}\p{N}]/u.test(s) })
  }
  return out
}

function cleanQuery(w: string): string {
  return w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
}

interface PopState {
  key: number
  query: string
  text: string
  loading: boolean
  x: number
  y: number
}

/**
 * Renders text where each word is hoverable/tappable to show a short gloss.
 * `getGloss` is expected to cache — this component calls it freely on hover.
 */
export function HoverGlossText({
  text,
  getGloss,
}: {
  text: string
  getGloss: (word: string) => Promise<string>
}) {
  const tokens = tokenize(text)
  const [pop, setPop] = useState<PopState | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeKey = useRef<number>(-1)

  function show(key: number, raw: string, el: HTMLElement) {
    const query = cleanQuery(raw)
    if (!query) return
    if (hideTimer.current) clearTimeout(hideTimer.current)
    activeKey.current = key
    const rect = el.getBoundingClientRect()
    const x = Math.min(Math.max(rect.left, 12), window.innerWidth - 260)
    const y = rect.bottom + 6
    setPop({ key, query, text: '', loading: true, x, y })
    getGloss(query)
      .then((g) => {
        if (activeKey.current === key) setPop((p) => (p && p.key === key ? { ...p, text: g, loading: false } : p))
      })
      .catch((e) => {
        if (activeKey.current === key)
          setPop((p) => (p && p.key === key ? { ...p, text: e?.message ?? 'Could not load meaning.', loading: false } : p))
      })
  }

  function scheduleHide() {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => {
      activeKey.current = -1
      setPop(null)
    }, 160)
  }

  return (
    <>
      <div className="prose-article">
        {renderParagraphs(tokens, {
          onEnter: show,
          onLeave: scheduleHide,
        })}
      </div>

      {pop && (
        <div
          className="pointer-events-none fixed z-50 max-w-[240px] rounded-lg border border-line bg-ink px-3 py-2 text-[13px] leading-snug text-paper shadow-card-hover"
          style={{ left: pop.x, top: pop.y }}
          role="tooltip"
        >
          <span className="font-serif font-semibold text-white">{pop.query}</span>
          <span className="mt-0.5 block text-paper/85">{pop.loading ? 'Looking up…' : pop.text}</span>
        </div>
      )}
    </>
  )
}

/** Rebuild paragraph <p> blocks from tokens (splitting on blank lines). */
function renderParagraphs(
  tokens: Token[],
  handlers: { onEnter: (key: number, raw: string, el: HTMLElement) => void; onLeave: () => void },
) {
  // Group tokens into paragraphs on double-newline whitespace tokens.
  const paras: Token[][] = [[]]
  for (const tok of tokens) {
    if (!tok.word && /\n\s*\n/.test(tok.t)) {
      paras.push([])
    } else {
      paras[paras.length - 1].push(tok)
    }
  }

  let key = 0
  return paras
    .filter((p) => p.some((tok) => tok.t.trim()))
    .map((para, pi) => (
      <p key={pi}>
        {para.map((tok) => {
          const k = key++
          if (!tok.word) return <span key={k}>{tok.t}</span>
          return (
            <span
              key={k}
              className="cursor-help rounded-sm decoration-brand/40 decoration-dotted underline-offset-2 hover:bg-brand-wash hover:underline"
              onMouseEnter={(e) => handlers.onEnter(k, tok.t, e.currentTarget)}
              onMouseLeave={handlers.onLeave}
              onClick={(e) => handlers.onEnter(k, tok.t, e.currentTarget)}
            >
              {tok.t}
            </span>
          )
        })}
      </p>
    ))
}
