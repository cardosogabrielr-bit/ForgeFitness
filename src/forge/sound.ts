/*
 * Sons e voz do modo FORGE.
 * - Web Audio para os beeps (curtos, não pedem o foco de áudio do sistema).
 * - iPhone/Safari: audioSession 'ambient' faz os sons tocarem JUNTO com a música, sem pausá-la.
 *   (Nesse modo o iPhone respeita a chave de silencioso.)
 * - Narração com a voz do sistema (speechSynthesis) em pt-BR.
 */
let ctx: AudioContext | null = null
let opts = { sound: true, voice: true }

/** Precisa ser chamado num toque do usuário (exigência dos navegadores para liberar áudio) */
export function unlockAudio(o: { sound: boolean; voice: boolean }) {
  opts = o
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } }
    if (nav.audioSession) nav.audioSession.type = 'ambient'
  } catch { /* não suportado */ }
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    tone(0, 0.01, 440, 0.0001) // "acorda" o áudio no iOS
  } catch { ctx = null }
  if (o.voice && 'speechSynthesis' in window) speechSynthesis.getVoices()
}

function tone(at: number, dur: number, freq: number, gain = 0.28, type: OscillatorType = 'sine') {
  if (!ctx) return
  const t = ctx.currentTime + at
  const o = ctx.createOscillator(); const g = ctx.createGain()
  o.type = type; o.frequency.value = freq
  o.connect(g); g.connect(ctx.destination)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.start(t); o.stop(t + dur + 0.02)
}

export const sfx = {
  tick: () => opts.sound && tone(0, 0.12, 880), // contagem regressiva
  go: () => { if (!opts.sound) return; tone(0, 0.18, 660, 0.3, 'square'); tone(0.18, 0.35, 990, 0.3, 'square') }, // começa a série
  stop: () => { if (!opts.sound) return; tone(0, 0.25, 520); tone(0.22, 0.4, 390) }, // fim da série
  ok: () => { if (!opts.sound) return; tone(0, 0.12, 784); tone(0.1, 0.12, 988); tone(0.2, 0.25, 1319) }, // série registrada (+XP)
  fail: () => opts.sound && tone(0, 0.45, 180, 0.3, 'sawtooth'),
  victory: () => {
    if (!opts.sound) return
    ;[523, 659, 784, 1047].forEach((f, i) => tone(i * 0.14, 0.3, f, 0.3, 'triangle'))
    tone(0.6, 0.9, 1047, 0.25, 'triangle')
  },
}

/** Narração desativada por enquanto: a voz do sistema pausa a música no iPhone */
const VOICE_ENABLED = false

export function say(text: string) {
  if (!VOICE_ENABLED || !opts.voice || !('speechSynthesis' in window)) return
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'pt-BR'
    const v = speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith('pt'))
    if (v) u.voice = v
    u.rate = 1.05
    speechSynthesis.speak(u)
  } catch { /* sem voz */ }
}

export const vibrate = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* sem vibração */ } }

/* ---------- Tela sempre ligada ---------- */
let lock: WakeLockSentinel | null = null
export async function keepAwake(on: boolean) {
  try {
    if (on && 'wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen')
    if (!on) { await lock?.release(); lock = null }
  } catch { /* navegador sem suporte ou bateria fraca */ }
}
