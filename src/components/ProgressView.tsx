import { ArrowLeft, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import type { Mistake, Progress, SessionRecord } from '../types'
import { languageByCode } from '../data/languages'

export function ProgressView({
  progress,
  mistakes,
  onBack,
}: {
  progress: Progress
  mistakes: Mistake[]
  onBack: () => void
}) {
  // Group sessions by language, oldest → newest for charting.
  const byLang = new Map<string, SessionRecord[]>()
  for (const r of [...progress.records].reverse()) {
    const list = byLang.get(r.lang) ?? []
    list.push(r)
    byLang.set(r.lang, list)
  }

  const langs = [...byLang.keys()].sort(
    (a, b) => (byLang.get(b)?.length ?? 0) - (byLang.get(a)?.length ?? 0),
  )

  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-6">
      <button onClick={onBack} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-mute hover:text-ink">
        <ArrowLeft size={16} /> Back
      </button>

      <p className="overline">Your progress</p>
      <h1 className="mt-1 font-serif text-2xl font-semibold leading-tight">Scores over time</h1>

      {langs.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-line bg-card px-4 py-8 text-center text-sm text-mute">
          No sessions yet. Finish a review and your score trend will appear here.
        </p>
      ) : (
        <div className="mt-6 space-y-5">
          {langs.map((code) => (
            <LanguageCard key={code} code={code} records={byLang.get(code) ?? []} mistakes={mistakes.filter((m) => m.lang === code)} />
          ))}
        </div>
      )}
    </div>
  )
}

function LanguageCard({ code, records, mistakes }: { code: string; records: SessionRecord[]; mistakes: Mistake[] }) {
  const lang = languageByCode(code)
  const scores = records.map((r) => r.score)
  const avg = Math.round(scores.reduce((s, n) => s + n, 0) / scores.length)
  const best = Math.max(...scores)

  // Trend: compare mean of the earlier half vs the later half.
  const half = Math.floor(scores.length / 2)
  const early = scores.slice(0, half)
  const late = scores.slice(half)
  const earlyAvg = early.length ? early.reduce((s, n) => s + n, 0) / early.length : avg
  const lateAvg = late.length ? late.reduce((s, n) => s + n, 0) / late.length : avg
  const delta = Math.round(lateAvg - earlyAvg)

  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg leading-none">{lang.flag}</span>
          <h2 className="font-serif text-lg font-semibold">{lang.endonym}</h2>
        </div>
        <Trend delta={delta} count={scores.length} />
      </div>

      <Chart records={records} />

      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <Metric value={String(records.length)} label="sessions" />
        <Metric value={String(avg)} label="avg score" />
        <Metric value={String(best)} label="best" />
      </div>

      {mistakes.length > 0 && (
        <p className="mt-3 text-center text-[12px] text-mute">
          {mistakes.length} correction{mistakes.length === 1 ? '' : 's'} in your review deck
        </p>
      )}
    </section>
  )
}

function Trend({ delta, count }: { delta: number; count: number }) {
  if (count < 4) {
    return <span className="text-[12px] text-mute">building history…</span>
  }
  const up = delta > 2
  const down = delta < -2
  const Icon = up ? TrendingUp : down ? TrendingDown : Minus
  const cls = up ? 'text-brand' : down ? 'text-ember' : 'text-mute'
  return (
    <span className={`inline-flex items-center gap-1 text-[12px] font-semibold ${cls}`}>
      <Icon size={14} /> {delta > 0 ? `+${delta}` : delta} pts
    </span>
  )
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="font-serif text-xl font-semibold leading-none">{value}</div>
      <div className="mt-1 text-[11px] uppercase tracking-wide2 text-mute">{label}</div>
    </div>
  )
}

/** Small SVG line chart: score (solid teal) and comprehension (faint). */
function Chart({ records }: { records: SessionRecord[] }) {
  const W = 640
  const H = 150
  const padX = 8
  const padY = 14
  const pts = records.slice(-24)

  const x = (i: number) => (pts.length <= 1 ? W / 2 : padX + (i * (W - padX * 2)) / (pts.length - 1))
  const y = (v: number) => padY + ((100 - v) * (H - padY * 2)) / 100

  const line = (key: 'score' | 'comprehension') =>
    pts.map((r, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(r[key]).toFixed(1)}`).join(' ')

  const scores = pts.map((r) => r.score)
  const latest = scores[scores.length - 1]
  const best = Math.max(...scores)
  const avg = Math.round(scores.reduce((s, n) => s + n, 0) / scores.length)
  const label = `Score trend over ${scores.length} session${scores.length === 1 ? '' : 's'}: latest ${latest}, average ${avg}, best ${best}.`

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-paper/50 p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" preserveAspectRatio="none" role="img" aria-label={label}>
        {[0, 50, 100].map((g) => (
          <line key={g} x1={padX} x2={W - padX} y1={y(g)} y2={y(g)} stroke="#EAE3D6" strokeWidth={1} />
        ))}
        <path d={line('comprehension')} fill="none" stroke="#B4871F" strokeOpacity={0.4} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <path d={line('score')} fill="none" stroke="#0F7A6B" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((r, i) => (
          <circle key={i} cx={x(i)} cy={y(r.score)} r={2.5} fill="#0F7A6B" />
        ))}
      </svg>
      <div className="mt-1.5 flex items-center justify-center gap-4 text-[11px] text-mute">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3 rounded bg-brand" /> score
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3 rounded bg-gold/50" /> comprehension
        </span>
      </div>
    </div>
  )
}
