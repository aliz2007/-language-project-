import { useEffect, useMemo, useState } from 'react'
import { Header } from './components/Header'
import { Home } from './components/Home'
import { ReadingView } from './components/ReadingView'
import { ExplainView } from './components/ExplainView'
import { FeedbackView } from './components/FeedbackView'
import { ProgressView } from './components/ProgressView'
import { MistakeReview } from './components/MistakeReview'
import { SettingsModal } from './components/SettingsModal'
import { fetchRandomArticle } from './lib/wikipedia'
import { reviewWithClaude, mockReview, type ReviewInput } from './lib/ai'
import { isSpeechSupported } from './lib/speech'
import { suggestLevel } from './lib/calibrate'
import {
  getApiKey,
  setApiKey as persistApiKey,
  loadPrefs,
  savePrefs,
  loadProgress,
  addRecord,
  clearProgress,
  loadMistakes,
  captureMistakes,
  reviewMistake,
  clearMistakes,
  loadSaved,
  saveArticle,
  removeSaved,
  clearSaved,
} from './lib/storage'
import type { Article, Feedback, InputMode, Level, Mistake, Progress, SavedArticle } from './types'

type Screen = 'home' | 'reading' | 'explain' | 'feedback' | 'progress' | 'review'

export default function App() {
  const speechSupported = useMemo(() => isSpeechSupported(), [])

  const [apiKey, setApiKey] = useState<string>(() => getApiKey())
  const [settingsOpen, setSettingsOpen] = useState(false)

  const savedPrefs = useMemo(() => loadPrefs(), [])
  const [lang, setLang] = useState<string>(savedPrefs?.lang ?? 'es')
  const [level, setLevel] = useState<Level>(savedPrefs?.level ?? 'intermediate')
  const [mode, setMode] = useState<InputMode>(
    savedPrefs?.mode && !(savedPrefs.mode === 'speak' && !speechSupported) ? savedPrefs.mode : speechSupported ? 'speak' : 'type',
  )
  const [autoCalibrate, setAutoCalibrate] = useState<boolean>(savedPrefs?.autoCalibrate ?? false)
  const [proxyUrl, setProxyUrl] = useState<string>(savedPrefs?.proxyUrl ?? '')

  const [screen, setScreen] = useState<Screen>('home')
  const [article, setArticle] = useState<Article | null>(null)
  // The level the CURRENT article was served at (may differ from the manual
  // baseline `level` when auto-calibrate is on). Never persisted over `level`.
  const [articleLevel, setArticleLevel] = useState<Level>(savedPrefs?.level ?? 'intermediate')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [progress, setProgress] = useState<Progress>(() => loadProgress())
  const [mistakes, setMistakes] = useState<Mistake[]>(() => loadMistakes())
  const [saved, setSaved] = useState<SavedArticle[]>(() => loadSaved())
  const [reviewQueue, setReviewQueue] = useState<Mistake[]>([])

  const [attemptAudio, setAttemptAudio] = useState<string | null>(null)
  const [capturedCount, setCapturedCount] = useState(0)

  const [loadingArticle, setLoadingArticle] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [homeError, setHomeError] = useState<string | null>(null)
  const [explainError, setExplainError] = useState<string | null>(null)

  const hasKey = apiKey.trim().length > 0
  const hasProxy = proxyUrl.trim().length > 0
  const aiReady = hasKey || hasProxy

  const now = Date.now()
  const dueCount = mistakes.filter((m) => m.dueAt <= now).length
  const suggestedLevel = autoCalibrate ? suggestLevel(progress, lang, level) : level
  const currentSaved = article ? saved.some((s) => s.article.url === article.url) : false

  useEffect(() => {
    savePrefs({ lang, level, mode, autoCalibrate, proxyUrl })
  }, [lang, level, mode, autoCalibrate, proxyUrl])

  // Keep window scrolled to top on screen change.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [screen, article])

  /** Set the current attempt's audio, revoking any previous blob URL. */
  function updateAttemptAudio(url: string | null) {
    setAttemptAudio((prev) => {
      if (prev && prev !== url) URL.revokeObjectURL(prev)
      return url
    })
  }

  async function loadArticle(toScreen: Screen = 'reading') {
    setHomeError(null)
    setLoadingArticle(true)
    updateAttemptAudio(null)
    // Auto-calibrate derives the level to serve, transiently — it does NOT
    // overwrite the learner's manually chosen `level`.
    const effectiveLevel = autoCalibrate ? suggestLevel(progress, lang, level) : level
    setArticleLevel(effectiveLevel)
    try {
      const a = await fetchRandomArticle(lang, effectiveLevel)
      setArticle(a)
      setFeedback(null)
      setScreen(toScreen)
    } catch (err: any) {
      setHomeError(err?.message ?? 'Could not load an article. Check your connection and try again.')
    } finally {
      setLoadingArticle(false)
    }
  }

  function resumeSaved(s: SavedArticle) {
    updateAttemptAudio(null)
    setLang(s.article.lang)
    setArticleLevel(s.level)
    setArticle(s.article)
    setFeedback(null)
    setExplainError(null)
    setScreen('reading')
  }

  async function handleSubmit(explanation: string, confidence?: number, audioUrl?: string) {
    if (!article) return
    setExplainError(null)
    setSubmitting(true)
    const watchMistakes = mistakes
      .filter((m) => m.lang === article.lang)
      .sort((a, b) => a.dueAt - b.dueAt)
      .slice(0, 8)
    const input: ReviewInput = { article, explanation, mode, speechConfidence: confidence, watchMistakes }
    try {
      const result = aiReady
        ? await reviewWithClaude(input, { apiKey, proxyUrl: hasProxy ? proxyUrl.trim() : undefined })
        : mockReview(input)

      updateAttemptAudio(audioUrl ?? null)

      const stamp = Date.now()
      const fresh = captureMistakes(article.lang, article.title, result, stamp)
      setCapturedCount(fresh.length)
      setMistakes(loadMistakes())

      setFeedback(result)
      setProgress(
        addRecord({
          id: `${stamp}-${Math.random().toString(36).slice(2, 8)}`,
          date: stamp,
          lang: article.lang,
          level: articleLevel,
          articleTitle: article.title,
          score: result.score,
          comprehension: result.comprehension,
          mode,
        }),
      )
      setScreen('feedback')
    } catch (err: any) {
      setExplainError(err?.message ?? 'Something went wrong getting your feedback.')
    } finally {
      setSubmitting(false)
    }
  }

  function toggleSaveCurrent() {
    if (!article) return
    const existing = saved.find((s) => s.article.url === article.url)
    if (existing) {
      setSaved(removeSaved(existing.id))
    } else {
      setSaved(
        saveArticle({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          savedAt: Date.now(),
          level: articleLevel,
          article,
        }),
      )
    }
  }

  function startReview() {
    const queue = mistakes.filter((m) => m.dueAt <= Date.now()).sort((a, b) => a.dueAt - b.dueAt)
    setReviewQueue(queue)
    setScreen('review')
  }

  function gradeMistake(id: string, remembered: boolean) {
    setMistakes(reviewMistake(id, remembered, Date.now()))
  }

  function handleSaveKey(key: string) {
    persistApiKey(key)
    setApiKey(key)
  }

  return (
    <div className="min-h-screen bg-paper bg-grain">
      <Header aiReady={aiReady} onHome={() => setScreen('home')} onSettings={() => setSettingsOpen(true)} />

      <main>
        {screen === 'home' && (
          <Home
            lang={lang}
            level={level}
            mode={mode}
            speechSupported={speechSupported}
            progress={progress}
            saved={saved}
            dueCount={dueCount}
            autoCalibrate={autoCalibrate}
            suggestedLevel={suggestedLevel}
            loading={loadingArticle}
            error={homeError}
            onLang={setLang}
            onLevel={setLevel}
            onMode={setMode}
            onStart={() => loadArticle('reading')}
            onReview={startReview}
            onProgress={() => setScreen('progress')}
            onResume={resumeSaved}
            onRemoveSaved={(id) => setSaved(removeSaved(id))}
          />
        )}

        {screen === 'reading' && article && (
          <ReadingView
            article={article}
            level={articleLevel}
            loadingNext={loadingArticle}
            isSaved={currentSaved}
            onToggleSave={toggleSaveCurrent}
            onExplain={() => {
              setExplainError(null)
              setScreen('explain')
            }}
            onSkip={() => loadArticle('reading')}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'explain' && article && (
          <ExplainView
            article={article}
            mode={mode}
            submitting={submitting}
            error={explainError}
            onSubmit={handleSubmit}
            onBack={() => setScreen('reading')}
            onSwitchToType={() => setMode('type')}
          />
        )}

        {screen === 'feedback' && article && feedback && (
          <FeedbackView
            feedback={feedback}
            article={article}
            mode={mode}
            isDemo={!aiReady}
            audioUrl={attemptAudio ?? undefined}
            isSaved={currentSaved}
            capturedCount={capturedCount}
            onToggleSave={toggleSaveCurrent}
            onNext={() => loadArticle('reading')}
            onRetry={() => {
              setExplainError(null)
              setScreen('explain')
            }}
            onHome={() => setScreen('home')}
          />
        )}

        {screen === 'progress' && <ProgressView progress={progress} mistakes={mistakes} onBack={() => setScreen('home')} />}

        {screen === 'review' && (
          <MistakeReview queue={reviewQueue} onGrade={gradeMistake} onDone={() => setScreen('home')} />
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        apiKey={apiKey}
        proxyUrl={proxyUrl}
        autoCalibrate={autoCalibrate}
        mistakeCount={mistakes.length}
        savedCount={saved.length}
        onSave={handleSaveKey}
        onSaveProxy={setProxyUrl}
        onToggleAutoCalibrate={setAutoCalibrate}
        onClearProgress={() => {
          clearProgress()
          setProgress({ records: [] })
        }}
        onClearMistakes={() => {
          clearMistakes()
          setMistakes([])
        }}
        onClearSaved={() => {
          clearSaved()
          setSaved([])
        }}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  )
}
