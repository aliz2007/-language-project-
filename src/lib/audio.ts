/**
 * Records microphone audio via MediaRecorder so the learner can play back and
 * hear their own attempt. This is capture + playback only — the Anthropic API
 * takes text, not audio, so pronunciation still can't be graded acoustically.
 * True acoustic scoring would need a dedicated speech model.
 */

export function isAudioRecordingSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof window !== 'undefined' &&
    'MediaRecorder' in window
  )
}

export class AudioRecorder {
  private recorder: MediaRecorder | null = null
  private stream: MediaStream | null = null
  private chunks: Blob[] = []
  private stopped = false

  async start(): Promise<void> {
    if (!isAudioRecordingSupported()) {
      throw new Error('Audio recording is not supported in this browser.')
    }
    this.stopped = false
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    // If stop()/cancel() ran while the permission prompt was open, tear the
    // freshly granted stream down instead of orphaning a live recorder.
    if (this.stopped) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    this.stream = stream
    this.chunks = []
    const recorder = new MediaRecorder(stream)
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data)
    }
    this.recorder = recorder
    recorder.start()
  }

  /** Stop recording and resolve with a playable object URL (or null if empty). */
  stop(): Promise<string | null> {
    this.stopped = true
    return new Promise((resolve) => {
      const recorder = this.recorder
      if (!recorder || recorder.state === 'inactive') {
        this.release()
        resolve(null)
        return
      }
      recorder.onstop = () => {
        const url = this.chunks.length ? URL.createObjectURL(new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' })) : null
        this.release()
        resolve(url)
      }
      recorder.stop()
    })
  }

  private release() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.recorder = null
  }

  cancel() {
    this.stopped = true
    try {
      if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop()
    } catch {
      /* ignore */
    }
    this.release()
  }
}
