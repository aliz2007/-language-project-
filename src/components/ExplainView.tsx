import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Mic, Square, ArrowLeft, Send, Keyboard, AlertTriangle, Lightbulb, Volume2, LifeBuoy } from 'lucide-react'
import type { Article, InputMode, Language } from '../types'
import { languageByCode } from '../data/languages'
import { Recognizer, isSpeechSupported } from '../lib/speech'
import { AudioRecorder, isAudioRecordingSupported } from '../lib/audio'
import { Spinner } from './ui'

const MIN_WORDS = 5

export function ExplainView({
  article,
  explainLanguage,
  mode,
  submitting,
  error,
  onSubmit,
  onBack,
  onSwitchToType,
}: {
  article: Article
  /** The language the learner will explain in (target, or another if assisted). */
  explainLanguage: Language
  mode: InputMode
  submitting: boolean
  error: string | null
  onSubmit: (explanation: string, confidence?: number, audioUrl?: string) => void
  onBack: () => void
  onSwitchToType: () => void
}) {
  const language = explainLanguage
  const target = languageByCode(article.lang)
  const assisted = explainLanguage.code !== article.lang
  const [text, setText] = useState('')
  const [interim, setInterim] = useState('')
  const [recording, setRecording] = useState(false)
  const [confidence, setConfidence] = useState<number | undefined>(undefined)
  const [micError, setMicError] = useState<string | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)

  const recognizerRef = useRef<Recognizer | null>(null)
  const audioRef = useRef<AudioRecorder | null>(null)
  const baseTextRef = useRef('')
  const mountedRef = useRef(true)
  const submittedRef = useRef(false)
  const audioUrlRef = useRef<string | null>(null)
  const speechOk = isSpeechSupported()
  const audioOk = isAudioRecordingSupported()

  useEffect(() => {
    audioUrlRef.current = audioUrl
  }, [audioUrl])

  useEffect(() => {
    return () => {
      mountedRef.current = false
      recognizerRef.current?.abort()
      audioRef.current?.cancel()
      // Revoke the recorded blob unless ownership was handed to App via submit.
      if (!submittedRef.current && audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    }
  }, [])

  const words = text.trim().split(/\s+/).filter(Boolean).length
  const canSubmit = words >= MIN_WORDS && !submitting && !recording

  function replaceAudio(url: string | null) {
    setAudioUrl((prev) => {
      if (prev && prev !== url) URL.revokeObjectURL(prev)
      return url
    })
  }

  async function startRecording() {
    setMicError(null)
    setInterim('')
    replaceAudio(null)
    baseTextRef.current = text.trim() ? text.trim() + ' ' : ''

    const rec = new Recognizer(language.speechTag, {
      onTranscript: (final, intrm) => {
        setText((baseTextRef.current + final).trimStart())
        setInterim(intrm)
      },
      onConfidence: (c) => setConfidence(c),
      onError: (msg) => {
        setMicError(msg)
        setRecording(false)
        recognizerRef.current?.abort()
        recognizerRef.current = null
        audioRef.current?.cancel()
        audioRef.current = null
      },
      onEnd: () => {
        setRecording(false)
        setInterim('')
      },
    })
    recognizerRef.current = rec
    rec.start()
    setRecording(true)

    // Best-effort audio capture so the learner can hear their own attempt.
    if (audioOk) {
      const audio = new AudioRecorder()
      audioRef.current = audio
      try {
        await audio.start()
      } catch {
        audioRef.current = null // fall back to transcript-only
      }
    }
  }

  async function stopRecording() {
    recognizerRef.current?.stop()
    setRecording(false)
    setInterim('')
    const audio = audioRef.current
    audioRef.current = null
    if (audio) {
      const url = await audio.stop()
      if (!mountedRef.current) {
        // Unmounted mid-stop: nobody owns this URL — free it instead of leaking.
        if (url) URL.revokeObjectURL(url)
        return
      }
      if (url) replaceAudio(url)
    }
  }

  const showVoice = mode === 'speak' && speechOk

  return (
    <div className="mx-auto max-w-3xl px-4 pb-40 pt-6 sm:px-6">
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-mute hover:text-ink">
        <ArrowLeft size={16} /> Back to the article
      </button>

      <p className="overline">Your turn</p>
      <h1 className="mt-1 text-balance font-serif text-2xl font-semibold leading-tight">
        Explain “{article.title}” in {language.endonym}
      </h1>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-soft">
        <Lightbulb size={15} className="mt-0.5 shrink-0 text-gold" />
        {assisted ? (
          <>
            In your own words, say what the {target.endonym} article is about and the main things you learned — written in{' '}
            {language.endonym}. Don't copy sentences; paraphrase.
          </>
        ) : (
          <>
            In your own words, say what the article is about and the main things you learned — in {language.endonym}, not
            your native language. Don't copy sentences; paraphrase.
          </>
        )}
      </p>

      {assisted && (
        <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-gold/30 bg-[#FBF6E9] px-3.5 py-2.5 text-[13px] leading-snug text-[#7a5f12]">
          <LifeBuoy size={14} className="mt-0.5 shrink-0" />
          Assisted attempt — you're explaining in {language.endonym} instead of {target.endonym}, so you'll get feedback on
          your comprehension but it's graded more leniently and scores lower.
        </p>
      )}

      {/* Voice controls */}
      {showVoice && (
        <div className="mt-6 flex flex-col items-center">
          <button
            onClick={recording ? stopRecording : startRecording}
            disabled={submitting}
            className={clsx(
              'relative grid h-20 w-20 place-items-center rounded-full text-white transition-transform active:scale-95',
              recording ? 'bg-ember shadow-ember' : 'bg-brand shadow-brand',
            )}
            aria-label={recording ? 'Stop recording' : 'Start recording'}
          >
            {recording && <span className="absolute inset-0 rounded-full bg-ember/40 animate-pulse-ring" />}
            {recording ? <Square size={26} fill="currentColor" /> : <Mic size={30} />}
          </button>
          <p className="mt-3 text-sm font-medium text-ink-soft">
            {recording ? 'Listening… tap to stop' : text ? 'Tap to keep speaking' : `Tap and speak in ${language.endonym}`}
          </p>
          <button onClick={onSwitchToType} className="mt-1 inline-flex items-center gap-1 text-xs text-mute hover:text-ink">
            <Keyboard size={12} /> or type instead
          </button>
        </div>
      )}

      {/* Playback of the learner's own audio */}
      {audioUrl && !recording && (
        <div className="mt-4 flex flex-col items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
            <Volume2 size={13} className="text-brand" /> Hear your attempt
          </span>
          <audio src={audioUrl} controls className="h-9 w-full max-w-sm" />
        </div>
      )}

      {/* Transcript / text area */}
      <div className="mt-5">
        <textarea
          value={text + (interim ? (text ? ' ' : '') + interim : '')}
          onChange={(e) => {
            setText(e.target.value)
            setInterim('')
          }}
          readOnly={recording}
          placeholder={
            showVoice
              ? 'Your spoken words will appear here — you can edit them before submitting.'
              : `Write your explanation in ${language.endonym}…`
          }
          rows={showVoice ? 5 : 8}
          className={clsx(
            'input min-h-[140px] resize-y font-serif text-[1.05rem] leading-relaxed',
            recording && 'border-ember/50 ring-2 ring-ember/15',
          )}
        />
        <div className="mt-1.5 flex items-center justify-between text-xs text-mute">
          <span className={clsx(words > 0 && words < MIN_WORDS && 'text-ember')}>
            {words} word{words === 1 ? '' : 's'}
            {words < MIN_WORDS && ` · at least ${MIN_WORDS} to submit`}
          </span>
          {mode === 'speak' && confidence !== undefined && !recording && (
            <span>recognition confidence {(confidence * 100).toFixed(0)}%</span>
          )}
        </div>
      </div>

      {micError && (
        <p className="mt-3 flex items-center gap-2 rounded-xl border border-ember/30 bg-ember-wash px-3.5 py-2.5 text-sm text-ember-dark">
          <AlertTriangle size={15} /> {micError}
        </p>
      )}
      {error && (
        <p className="mt-3 flex items-center gap-2 rounded-xl border border-ember/30 bg-ember-wash px-3.5 py-2.5 text-sm text-ember-dark">
          <AlertTriangle size={15} /> {error}
        </p>
      )}

      {/* Submit bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
          <button
            onClick={() => {
              submittedRef.current = true // ownership of the audio URL passes to App
              onSubmit(text.trim(), mode === 'speak' ? confidence : undefined, audioUrl ?? undefined)
            }}
            disabled={!canSubmit}
            className="btn-primary flex-1 !py-3"
          >
            {submitting ? (
              <>
                <Spinner /> Reviewing your {language.name}…
              </>
            ) : (
              <>
                <Send size={18} /> Get my feedback
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
