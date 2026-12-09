/* Cardio por tempo × intensidade (esteira, bike, elíptico, escada, remo…) */

export interface CardioPlan {
  mode: 'continuo' | 'intervalado'
  totalMin: number // duração total, incluindo aquecimento e desaquecimento
  warmupMin?: number
  cooldownMin?: number
  // contínuo
  intensity?: string // ex.: "6,5 km/h · inclinação 8%"
  // intervalado (HIIT): estímulo forte alternado com recuperação
  workSec?: number
  recSec?: number
  workIntensity?: string // ex.: "8 km/h · correndo"
  recIntensity?: string // ex.: "5 km/h · andando"
}

export type PhaseKind = 'aquecimento' | 'estimulo' | 'recuperacao' | 'continuo' | 'desaquecimento'
export interface Phase { kind: PhaseKind; sec: number; label: string; intensity?: string; round?: number }

export const PHASE_NAME: Record<PhaseKind, string> = {
  aquecimento: 'Aquecimento', estimulo: 'Estímulo', recuperacao: 'Recuperação', continuo: 'Ritmo contínuo', desaquecimento: 'Desaquecimento',
}
export const PHASE_COLOR: Record<PhaseKind, string> = {
  aquecimento: '#5fd3c6', estimulo: '#ff6b2c', recuperacao: '#7cb7ff', continuo: '#f5c542', desaquecimento: '#5fd3c6',
}

export const defaultCardio = (): CardioPlan => ({
  mode: 'intervalado', totalMin: 30, warmupMin: 5, cooldownMin: 5,
  workSec: 60, recSec: 90, workIntensity: '8 km/h · correndo', recIntensity: '5 km/h · andando',
})

export function fmtSec(sec: number) {
  const m = Math.floor(sec / 60), s = Math.round(sec % 60)
  return s ? `${m}:${String(s).padStart(2, '0')}` : `${m} min`
}
const clockSec = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, Math.round(sec % 60))).padStart(2, '0')}`
export { clockSec }

/** Quantos ciclos estímulo+recuperação cabem no bloco principal */
export function rounds(c: CardioPlan) {
  if (c.mode !== 'intervalado') return 0
  const main = Math.max(0, (c.totalMin - (c.warmupMin ?? 0) - (c.cooldownMin ?? 0)) * 60)
  const cycle = (c.workSec ?? 60) + (c.recSec ?? 60)
  return Math.max(1, Math.floor(main / cycle))
}

/** Sequência de fases para o cronômetro */
export function phases(c: CardioPlan): Phase[] {
  const out: Phase[] = []
  if (c.warmupMin) out.push({ kind: 'aquecimento', sec: c.warmupMin * 60, label: 'Aquecimento', intensity: c.recIntensity ?? 'leve' })
  if (c.mode === 'intervalado') {
    const n = rounds(c)
    for (let r = 1; r <= n; r++) {
      out.push({ kind: 'estimulo', sec: c.workSec ?? 60, label: `Estímulo ${r}/${n}`, intensity: c.workIntensity, round: r })
      out.push({ kind: 'recuperacao', sec: c.recSec ?? 60, label: `Recuperação ${r}/${n}`, intensity: c.recIntensity, round: r })
    }
  } else {
    const main = Math.max(1, c.totalMin - (c.warmupMin ?? 0) - (c.cooldownMin ?? 0))
    out.push({ kind: 'continuo', sec: main * 60, label: 'Ritmo contínuo', intensity: c.intensity })
  }
  if (c.cooldownMin) out.push({ kind: 'desaquecimento', sec: c.cooldownMin * 60, label: 'Desaquecimento', intensity: c.recIntensity ?? 'leve' })
  return out
}

/** Resumo curto (listas e observações) */
export function cardioSummary(c: CardioPlan) {
  if (c.mode === 'intervalado') return `${c.totalMin} min intervalado · ${fmtSec(c.workSec ?? 60)} forte / ${fmtSec(c.recSec ?? 60)} leve × ${rounds(c)}`
  return `${c.totalMin} min contínuo${c.intensity ? ` · ${c.intensity}` : ''}`
}

/** Normaliza o que vier da IA ou de dados antigos */
export function cleanCardio(raw: unknown): CardioPlan | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Partial<CardioPlan>
  const n = (v: unknown, min: number, max: number, d?: number) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d }
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : undefined)
  const mode = r.mode === 'continuo' ? 'continuo' : 'intervalado'
  return {
    mode, totalMin: n(r.totalMin, 5, 180, 30)!, warmupMin: n(r.warmupMin, 0, 30, 0), cooldownMin: n(r.cooldownMin, 0, 30, 0),
    intensity: s(r.intensity), workSec: mode === 'intervalado' ? n(r.workSec, 10, 600, 60) : undefined,
    recSec: mode === 'intervalado' ? n(r.recSec, 10, 600, 90) : undefined, workIntensity: s(r.workIntensity), recIntensity: s(r.recIntensity),
  }
}
