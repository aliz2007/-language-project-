import { useEffect, useRef, useState } from 'react'
import { X, KeyRound, ExternalLink, Eye, EyeOff, ShieldCheck, Trash2, Check, Server, Gauge, Cpu } from 'lucide-react'
import { PROVIDERS, PROVIDER_ORDER, type AIConfig, type Provider } from '../lib/providers'

export function SettingsModal({
  open,
  aiConfig,
  proxyUrl,
  autoCalibrate,
  mistakeCount,
  savedCount,
  onSaveAI,
  onSaveProxy,
  onToggleAutoCalibrate,
  onClearProgress,
  onClearMistakes,
  onClearSaved,
  onClose,
}: {
  open: boolean
  aiConfig: AIConfig
  proxyUrl: string
  autoCalibrate: boolean
  mistakeCount: number
  savedCount: number
  onSaveAI: (config: AIConfig) => void
  onSaveProxy: (url: string) => void
  onToggleAutoCalibrate: (on: boolean) => void
  onClearProgress: () => void
  onClearMistakes: () => void
  onClearSaved: () => void
  onClose: () => void
}) {
  const [provider, setProvider] = useState<Provider>(aiConfig.provider)
  const [model, setModel] = useState(aiConfig.model)
  const [key, setKey] = useState(aiConfig.apiKey)
  const [baseUrl, setBaseUrl] = useState(aiConfig.baseUrl)
  const [proxy, setProxy] = useState(proxyUrl)
  const [show, setShow] = useState(false)
  const [saved, setSaved] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Re-sync inputs to fresh props each time the modal opens.
  useEffect(() => {
    if (open) {
      setProvider(aiConfig.provider)
      setModel(aiConfig.model)
      setKey(aiConfig.apiKey)
      setBaseUrl(aiConfig.baseUrl)
      setProxy(proxyUrl)
      setSaved(false)
      setConfirmClear(false)
    }
    // Only when the open state toggles — not on every prop change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(
    () => () => {
      if (savedTimer.current) clearTimeout(savedTimer.current)
    },
    [],
  )

  if (!open) return null

  const meta = PROVIDERS[provider]

  function changeProvider(p: Provider) {
    setProvider(p)
    setModel(PROVIDERS[p].defaultModel) // default model for the new provider (editable)
  }

  function save() {
    onSaveAI({ provider, model: model.trim(), apiKey: key.trim(), baseUrl: baseUrl.trim() })
    onSaveProxy(proxy.trim())
    setSaved(true)
    if (savedTimer.current) clearTimeout(savedTimer.current)
    savedTimer.current = setTimeout(() => setSaved(false), 1500)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line bg-paper p-5 shadow-card-hover animate-fade-in sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold">Settings</h2>
          <button onClick={onClose} className="btn-ghost !p-2" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* Provider */}
        <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-ink">
          <Cpu size={15} /> AI provider
        </label>
        <p className="mb-2.5 text-[13px] leading-relaxed text-ink-soft">
          Bring your own key from any of these. The key is stored only in this browser and sent directly from your device
          to the provider.
        </p>
        <select value={provider} onChange={(e) => changeProvider(e.target.value as Provider)} className="input">
          {PROVIDER_ORDER.map((p) => (
            <option key={p} value={p}>
              {PROVIDERS[p].label}
            </option>
          ))}
        </select>

        {/* Model */}
        <label className="mb-1.5 mt-4 block text-sm font-bold text-ink">Model</label>
        <input
          type="text"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder={meta.defaultModel || 'model name'}
          spellCheck={false}
          autoComplete="off"
          className="input font-mono text-sm"
        />
        <p className="mt-1 text-[12px] text-mute">{meta.note}</p>

        {/* Base URL (compatible only) */}
        {meta.needsBaseUrl && (
          <>
            <label className="mb-1.5 mt-4 block text-sm font-bold text-ink">Base URL</label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.example.com/v1"
              spellCheck={false}
              autoComplete="off"
              className="input font-mono text-sm"
            />
            <p className="mt-1 text-[12px] text-mute">OpenAI-style endpoint; the app calls {'{base}/chat/completions'}.</p>
          </>
        )}

        {/* API key */}
        <label className="mb-1.5 mt-4 flex items-center gap-1.5 text-sm font-bold text-ink">
          <KeyRound size={15} /> API key
        </label>
        <div className="relative">
          <input
            type={show ? 'text' : 'password'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={meta.keyHint}
            spellCheck={false}
            autoComplete="off"
            className="input pr-10 font-mono text-sm"
          />
          <button
            onClick={() => setShow((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-mute hover:text-ink"
            aria-label={show ? 'Hide key' : 'Show key'}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {/* Optional Anthropic proxy */}
        <label className="mb-1.5 mt-4 flex items-center gap-1.5 text-sm font-bold text-ink">
          <Server size={15} /> Review proxy <span className="font-normal text-mute">(optional, Anthropic)</span>
        </label>
        <p className="mb-2.5 text-[13px] leading-relaxed text-ink-soft">
          For a shared deployment on the Anthropic provider: point this at your own endpoint that holds the key
          server-side. See <code className="rounded bg-brand-wash px-1 text-brand-dark">functions/review.js</code> in the repo.
        </p>
        <input
          type="url"
          value={proxy}
          onChange={(e) => setProxy(e.target.value)}
          placeholder="https://your-worker.example.com/review"
          spellCheck={false}
          autoComplete="off"
          className="input font-mono text-sm"
        />

        <div className="mt-3 flex items-center gap-2">
          <button onClick={save} className="btn-primary">
            {saved ? (
              <>
                <Check size={16} /> Saved
              </>
            ) : (
              'Save'
            )}
          </button>
          {key && (
            <button
              onClick={() => {
                setKey('')
                onSaveAI({ provider, model: model.trim(), apiKey: '', baseUrl: baseUrl.trim() })
              }}
              className="btn-ghost"
            >
              Remove key
            </button>
          )}
          {meta.keyUrl && (
            <a
              href={meta.keyUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              Get a key <ExternalLink size={12} />
            </a>
          )}
        </div>

        <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-brand-wash px-3 py-2.5 text-[12px] leading-relaxed text-brand-dark">
          <ShieldCheck size={14} className="mt-0.5 shrink-0" />
          Without a key or proxy, the app runs in demo mode: the full read-and-explain flow works, but the review is a local
          placeholder rather than a real assessment.
        </p>

        <hr className="my-5 border-line" />

        {/* Auto-calibrate */}
        <button
          onClick={() => onToggleAutoCalibrate(!autoCalibrate)}
          className="flex w-full items-center justify-between gap-3 text-left"
          role="switch"
          aria-checked={autoCalibrate}
        >
          <span className="flex items-start gap-2">
            <Gauge size={16} className="mt-0.5 shrink-0 text-brand" />
            <span>
              <span className="block text-sm font-bold text-ink">Auto-calibrate difficulty</span>
              <span className="block text-[12px] text-mute">Nudge the level up or down based on your recent scores.</span>
            </span>
          </span>
          <span className={'relative h-6 w-10 shrink-0 rounded-full transition-colors ' + (autoCalibrate ? 'bg-brand' : 'bg-line')}>
            <span
              className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
              style={{ transform: autoCalibrate ? 'translateX(16px)' : 'translateX(0)' }}
            />
          </span>
        </button>

        <hr className="my-5 border-line" />

        {/* Data */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-bold text-ink">Your data</div>
              <div className="text-[12px] text-mute">Everything is stored locally on this device.</div>
            </div>
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onClearProgress()
                    setConfirmClear(false)
                  }}
                  className="btn-ember !py-2"
                >
                  Clear history
                </button>
                <button onClick={() => setConfirmClear(false)} className="btn-ghost !py-2">
                  Cancel
                </button>
              </div>
            ) : (
              <button onClick={() => setConfirmClear(true)} className="btn-ghost !py-2 text-ember-dark">
                <Trash2 size={15} /> Clear history
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={onClearMistakes} disabled={mistakeCount === 0} className="btn-ghost !py-2 text-xs disabled:opacity-40">
              Clear review deck ({mistakeCount})
            </button>
            <button onClick={onClearSaved} disabled={savedCount === 0} className="btn-ghost !py-2 text-xs disabled:opacity-40">
              Clear saved articles ({savedCount})
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
