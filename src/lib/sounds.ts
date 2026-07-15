let ctx: AudioContext | null = null
let muted = false

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext
    ctx = new AudioCtx()
  }
  return ctx
}

export function setMuted(value: boolean): void {
  muted = value
}

export function isMuted(): boolean {
  return muted
}

function beep(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gain = 0.08,
): void {
  if (muted) return
  const audio = getCtx()
  if (!audio) return
  if (audio.state === 'suspended') void audio.resume()

  const osc = audio.createOscillator()
  const g = audio.createGain()
  osc.type = type
  osc.frequency.value = freq
  g.gain.value = gain
  osc.connect(g)
  g.connect(audio.destination)
  const now = audio.currentTime
  g.gain.setValueAtTime(gain, now)
  g.gain.exponentialRampToValueAtTime(0.001, now + duration)
  osc.start(now)
  osc.stop(now + duration)
}

export const sounds = {
  chip: () => beep(180, 0.08, 'triangle', 0.06),
  deal: () => beep(320, 0.05, 'square', 0.03),
  flip: () => beep(520, 0.07, 'sine', 0.04),
  win: () => {
    beep(523, 0.12, 'sine', 0.07)
    setTimeout(() => beep(659, 0.12, 'sine', 0.07), 90)
    setTimeout(() => beep(784, 0.18, 'sine', 0.08), 180)
  },
  lose: () => beep(140, 0.25, 'sawtooth', 0.04),
  click: () => beep(700, 0.04, 'square', 0.025),
  fold: () => beep(220, 0.1, 'triangle', 0.05),
  allIn: () => {
    beep(400, 0.1, 'square', 0.06)
    setTimeout(() => beep(600, 0.15, 'square', 0.07), 80)
  },
}
