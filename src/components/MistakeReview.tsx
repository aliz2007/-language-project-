import { useState } from 'react'
import { ArrowLeft, Check, X, Eye, PartyPopper } from 'lucide-react'
import type { Mistake } from '../types'
import { languageByCode } from '../data/languages'

const CATEGORY_LABEL: Record<Mistake['category'], string> = {
  grammar: 'Grammar',
  syntax: 'Syntax',
  vocabulary: 'Vocabulary',
}

export function MistakeReview({
  queue,
  onGrade,
  onDone,
}: {
  /** Snapshot of the cards due when the review started. */
  queue: Mistake[]
  onGrade: (id: string, remembered: boolean) => void
  onDone: () => void
}) {
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [reviewed, setReviewed] = useState(0)

  const card = queue[index]

  function grade(remembered: boolean) {
    if (!card) return
    onGrade(card.id, remembered)
    setReviewed((n) => n + 1)
    setRevealed(false)
    setIndex((i) => i + 1)
  }

  if (!card) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-24 pt-10 sm:px-6">
        <div className="card flex flex-col items-center gap-3 p-8 text-center animate-fade-in">
          <PartyPopper size={28} className="text-brand" />
          <h1 className="font-serif text-2xl font-semibold">
            {reviewed > 0 ? 'Review complete' : 'Nothing due'}
          </h1>
          <p className="text-sm text-ink-soft">
            {reviewed > 0
              ? `You reviewed ${reviewed} correction${reviewed === 1 ? '' : 's'}. They'll come back around when they're due.`
              : "You're all caught up — no corrections are due for review right now."}
          </p>
          <button onClick={onDone} className="btn-primary mt-2">
            Back home
          </button>
        </div>
      </div>
    )
  }

  const lang = languageByCode(card.lang)

  return (
    <div className="mx-auto max-w-xl px-4 pb-24 pt-6 sm:px-6">
      <div className="mb-5 flex items-center justify-between">
        <button onClick={onDone} className="inline-flex items-center gap-1.5 text-sm font-medium text-mute hover:text-ink">
          <ArrowLeft size={16} /> Exit
        </button>
        <span className="text-xs text-mute">
          {index + 1} / {queue.length}
        </span>
      </div>

      <p className="overline">Spaced repetition</p>
      <h1 className="mt-1 font-serif text-2xl font-semibold leading-tight">Do you remember the fix?</h1>

      <div className="mt-5 card p-5 animate-fade-in-still">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="chip chip-active !cursor-default !py-1">
            <span className="leading-none">{lang.flag}</span> {lang.endonym}
          </span>
          <span className="chip !cursor-default !py-1">{CATEGORY_LABEL[card.category]}</span>
        </div>

        <p className="text-[13px] font-medium text-mute">Your original words</p>
        <p className="mt-1 font-serif text-lg text-ember-dark">{card.excerpt}</p>

        <p className="mt-4 text-[13px] font-medium text-mute">What was off</p>
        <p className="mt-1 text-sm text-ink-soft">{card.issue}</p>

        {revealed ? (
          <div className="mt-4 rounded-xl border border-brand/25 bg-brand-wash p-4 animate-fade-in-still">
            <p className="text-[13px] font-medium text-brand-dark">The correction</p>
            <p className="mt-1 font-serif text-lg font-semibold text-brand-dark">{card.correction}</p>
          </div>
        ) : (
          <button onClick={() => setRevealed(true)} className="btn-ghost mt-5 w-full">
            <Eye size={16} /> Reveal the correction
          </button>
        )}
      </div>

      {revealed && (
        <div className="mt-4 grid grid-cols-2 gap-3 animate-fade-in-still">
          <button onClick={() => grade(false)} className="btn-ghost !py-3 text-ember-dark">
            <X size={17} /> Missed it
          </button>
          <button onClick={() => grade(true)} className="btn-primary !py-3">
            <Check size={17} /> Got it
          </button>
        </div>
      )}
    </div>
  )
}
