import { useState } from 'react'
import {
  ExternalLink,
  RefreshCw,
  MessageSquareText,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  LifeBuoy,
  MousePointerClick,
  Languages,
  X,
} from 'lucide-react'
import type { Article, Level } from '../types'
import { LANGUAGES, languageByCode } from '../data/languages'
import { HoverGlossText } from './HoverGlossText'
import { Spinner } from './ui'

export function ReadingView({
  article,
  level,
  loadingNext,
  isSaved,
  wordHelp,
  explainLangCode,
  aiReady,
  getGloss,
  onToggleWordHelp,
  onSetExplainLang,
  onToggleSave,
  onExplain,
  onSkip,
  onBack,
}: {
  article: Article
  level: Level
  loadingNext: boolean
  isSaved: boolean
  wordHelp: boolean
  explainLangCode: string
  aiReady: boolean
  getGloss: (word: string) => Promise<string>
  onToggleWordHelp: () => void
  onSetExplainLang: (code: string) => void
  onToggleSave: () => void
  onExplain: () => void
  onSkip: () => void
  onBack: () => void
}) {
  const language = languageByCode(article.lang)
  const paragraphs = article.extract.split(/\n+/).filter((p) => p.trim().length > 0)
  const [showHelp, setShowHelp] = useState(false)

  const explainingInOther = explainLangCode !== article.lang
  const assisted = wordHelp || explainingInOther

  return (
    <div className="mx-auto max-w-3xl px-4 pb-32 pt-6 sm:px-6">
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-mute hover:text-ink">
        <ArrowLeft size={16} /> Back
      </button>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="chip chip-active !cursor-default">
          <span className="text-base leading-none">{language.flag}</span>
          {language.endonym}
        </span>
        <span className="chip !cursor-default capitalize">{level}</span>
        {assisted && (
          <span className="chip !cursor-default border-gold/40 bg-[#F7EFD9] text-[#8a6a14]">
            <LifeBuoy size={13} /> Assisted
          </span>
        )}
        <button
          onClick={onToggleSave}
          className={
            'ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ' +
            (isSaved ? 'border-brand/50 bg-brand-wash text-brand-dark' : 'border-line bg-card text-ink-soft hover:border-brand/40')
          }
          aria-pressed={isSaved}
        >
          {isSaved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
          {isSaved ? 'Saved' : 'Save'}
        </button>
      </div>

      {/* "I'm stuck" entry */}
      {!showHelp && !assisted && (
        <button
          onClick={() => setShowHelp(true)}
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-dark"
        >
          <LifeBuoy size={15} /> Struggling to understand it? Get help
        </button>
      )}

      {(showHelp || assisted) && (
        <div className="mb-4 rounded-2xl border border-gold/30 bg-[#FBF6E9] p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#7a5f12]">
              <LifeBuoy size={15} /> Stuck? Two ways to make it easier
            </h2>
            <button onClick={() => setShowHelp(false)} className="p-1 text-mute hover:text-ink" aria-label="Hide help">
              <X size={16} />
            </button>
          </div>

          {/* Aid 1: word help */}
          <button
            onClick={onToggleWordHelp}
            disabled={!aiReady}
            className={
              'flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors disabled:opacity-50 ' +
              (wordHelp ? 'border-brand/60 bg-brand-wash' : 'border-line bg-card hover:border-brand/40')
            }
          >
            <MousePointerClick size={18} className={'mt-0.5 shrink-0 ' + (wordHelp ? 'text-brand' : 'text-ink-soft')} />
            <span>
              <span className="block text-sm font-semibold text-ink">
                Explain each word on hover {wordHelp && <span className="text-brand-dark">· on</span>}
              </span>
              <span className="block text-[12px] leading-tight text-mute">
                {aiReady
                  ? 'Hover (or tap) any word in the article to see its meaning in English.'
                  : 'Add an AI key in Settings to enable word help.'}
              </span>
            </span>
          </button>

          {/* Aid 2: explain in another language */}
          <div className="mt-2.5 flex items-start gap-3 rounded-xl border border-line bg-card px-3.5 py-3">
            <Languages size={18} className="mt-0.5 shrink-0 text-ink-soft" />
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">Explain in a language you know</span>
              <span className="mb-2 block text-[12px] leading-tight text-mute">
                Instead of {language.endonym}, explain what you understood in another language.
              </span>
              <select
                value={explainLangCode}
                onChange={(e) => onSetExplainLang(e.target.value)}
                className="input py-2 text-sm"
              >
                <option value={article.lang}>{language.endonym} — the article's language (graded fully)</option>
                {LANGUAGES.filter((l) => l.code !== article.lang).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.endonym}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="mt-3 text-[12px] leading-snug text-[#7a5f12]">
            Using either aid marks this as an <strong>assisted attempt</strong> — you'll still get feedback, but it's graded
            more leniently and scores lower.
          </p>
        </div>
      )}

      <article className="card overflow-hidden">
        {article.thumbnail && (
          <div className="h-44 w-full overflow-hidden border-b border-line bg-paper sm:h-56">
            <img src={article.thumbnail} alt="" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="p-5 sm:p-7">
          <h1 className="font-serif text-2xl font-semibold leading-tight sm:text-[1.75rem]">{article.title}</h1>
          <a
            href={article.url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
          >
            Wikipedia <ExternalLink size={12} />
          </a>
          {wordHelp ? (
            <div className="mt-4">
              <HoverGlossText text={article.extract} getGloss={getGloss} />
            </div>
          ) : (
            <div className="prose-article mt-4">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
        </div>
      </article>

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
          <button onClick={onSkip} disabled={loadingNext} className="btn-ghost shrink-0">
            {loadingNext ? <Spinner /> : <RefreshCw size={16} />}
            <span className="hidden sm:inline">New article</span>
          </button>
          <button onClick={onExplain} className="btn-primary flex-1 !py-3">
            <MessageSquareText size={18} /> I've read it — let me explain
          </button>
        </div>
      </div>
    </div>
  )
}
