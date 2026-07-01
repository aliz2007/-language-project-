# LinguaRead · Read it. Explain it. Master it.

A language-learning web app for people who **already speak** a language and want
to get **better** at it — while picking up general knowledge along the way.

The loop is simple:

1. **Read** a random, genuinely interesting article pulled live from Wikipedia,
   in the language you're practising.
2. **Explain** what you understood — *in that language* — by **speaking** (with
   your microphone) or **typing**.
3. **Get reviewed** by an AI tutor (Claude) that grades your **comprehension**
   and flags errors of **grammar**, **syntax/word-order**, **vocabulary** and —
   when you speak — **pronunciation**, with concrete corrections and an honest
   score.

Because you have to reconstruct the meaning in your own words, you practise
*active* production instead of passive recognition — and learn something new
every session.

---

## ✨ Features

- **10 languages** (Spanish, French, German, Italian, Portuguese, Dutch,
  English, Russian, Japanese, Chinese), each from its own Wikipedia.
- **Three levels** that tune article length/density (beginner → advanced), with
  optional **auto-calibration** that nudges the level from your recent scores.
- **Speak or type** — voice uses the browser's Web Speech API; the transcript is
  editable before you submit. When you speak, the app also **records your audio
  so you can play it back and hear yourself**.
- **Bring any AI** — Anthropic (Claude), OpenAI (ChatGPT), Groq, Google Gemini,
  or any OpenAI-compatible endpoint. Pick the provider and model in Settings;
  the key stays in your browser and is sent straight to that provider.
- **AI review** returning structured, categorised feedback with corrections in
  the target language and explanations in English.
- **Stuck? "I'm stuck" help** — hover (or tap) any word to see its meaning, or
  explain in a language you already know. Either aid marks the attempt as
  *assisted*: you still get feedback, but it's graded leniently and scores lower.
- **Spaced repetition** — every correction the tutor flags becomes a flashcard,
  resurfaced for review on an SM-2-style schedule, and the tutor watches for your
  recurring mistakes.
- **Per-language progress charts** — score and comprehension trends over time.
- **Save & re-attempt** — bookmark an article and try explaining it again later.
- **Progress tracking** — streak, average score, best score and recent sessions,
  stored locally in your browser.
- **Demo mode** — the whole flow works with **no API key**; the review is a local
  placeholder until you add a key.

Everything (progress, saved articles, review deck, preferences) is stored in
your browser's `localStorage` — there is no account and no server.

## 🧱 Stack

Vite · React · TypeScript · Tailwind CSS · lucide-react. AI providers are called
directly over `fetch` (no SDK), so any provider works. No backend — static site.

## 🚀 Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
npm run preview  # preview the build
```

Open the app, click the gear → **Settings**, choose an AI provider (Anthropic,
OpenAI, Groq, Gemini, or a custom OpenAI-compatible endpoint), set the model, and
paste that provider's API key to enable real feedback. The key is stored only in
your browser (`localStorage`) and is sent **directly** from your device to the
provider — it never passes through any server of ours.

## 🔌 How it works

| Concern | Where |
| --- | --- |
| Random articles | `src/lib/wikipedia.ts` — public Wikipedia Action API (`origin=*` CORS), filtered to fit the chosen level. |
| Speech-to-text | `src/lib/speech.ts` — thin wrapper over `SpeechRecognition`. |
| AI providers | `src/lib/providers.ts` — one `fetch`-based layer for Anthropic / OpenAI / Groq / Gemini / OpenAI-compatible. |
| AI review + word help | `src/lib/ai.ts` — `reviewWithAI()` (structured JSON, assisted-attempt aware) and `glossWord()`; includes an offline mock. |
| Storage | `src/lib/storage.ts` — AI config, preferences, progress, review deck and saved articles in `localStorage`. |
| Screens | `src/components/` — `Home` · `ReadingView` · `ExplainView` · `FeedbackView` · `SettingsModal`. |

### A note on pronunciation

The browser speech API returns **text**, not audio, and the text LLM APIs take
text (and images), **not audio** — so the app can't grade pronunciation acoustically.
Two things bridge the gap: the app records your microphone with `MediaRecorder`
so you can **play back and hear your own attempt**, and it passes the transcript
(plus the recogniser's confidence) to the AI, which flags *likely* pronunciation
difficulties — framed as "likely", not measured. True acoustic scoring would
need a dedicated speech model and remains a natural next step.

## ⚙️ Configuration

No build-time configuration is required. Optionally, a deployment can bake in a
default key via `VITE_ANTHROPIC_API_KEY` (see `.env.example`) — but note anything
in `VITE_*` ships to the client, so only do that for a private/internal build.

### Optional review proxy (shared deployments)

By default each user pastes their own Anthropic key. For a **shared** deployment
where you don't want that, deploy the reference proxy in
[`functions/review.js`](functions/review.js) (Cloudflare Pages Functions; adapt
freely for Vercel/Netlify), set the `ANTHROPIC_API_KEY` secret on it, and paste
the proxy's URL into the app's **Settings → Review proxy**. Reviews then flow
through the proxy — the key stays server-side and never reaches the browser. The
static site itself is unchanged and still works without the proxy.

## 🌐 Hosting

The bundle is small and fully static — deploy `dist/` to Cloudflare Pages,
Vercel, Netlify, GitHub Pages, or any static host. Connect the repo and set the
build command to `npm run build` and the output directory to `dist/`.

## 🗺️ Ideas / roadmap

Shipped: spaced repetition of your mistakes · save & re-attempt articles ·
per-language progress charts · difficulty auto-calibration · record & play back
your own audio · optional backend proxy.

Still open:

- **Acoustic** pronunciation scoring with a real audio/speech model (the current
  audio feature is capture + playback only — Claude can't hear it).
- Export/import of your progress and review deck.
- Cloze/typing drills generated from your review deck.
