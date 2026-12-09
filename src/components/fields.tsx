import type { Profile } from '../db'
import { DAYS, EQUIP, GOALS, LEVELS, LOCATIONS, MINUTES } from '../options'

export function Choice<T extends string | number>({ options, value, onChange, fmt }: {
  options: readonly T[]; value: T; onChange: (v: T) => void; fmt?: (v: T) => string
}) {
  return (
    <div className="row wrap">
      {options.map((o) => (
        <button key={String(o)} type="button" className={'chip' + (o === value ? ' on' : '')} onClick={() => onChange(o)}>
          {fmt ? fmt(o) : o}
        </button>
      ))}
    </div>
  )
}

export function MultiChoice({ options, value, onChange }: { options: readonly string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="row wrap">
      {options.map((o) => (
        <button key={o} type="button" className={'chip' + (value.includes(o) ? ' on' : '')}
          onClick={() => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])}>{o}</button>
      ))}
    </div>
  )
}

/** Preferências de treino (usado no Perfil e na tela da IA) */
export function TrainingFields({ p, set }: { p: Profile; set: <K extends keyof Profile>(k: K, v: Profile[K]) => void }) {
  return (
    <>
      <div className="field">Objetivo<Choice options={GOALS} value={p.goal} onChange={(v) => set('goal', v)} /></div>
      <div className="field">Nível<Choice options={LEVELS} value={p.level} onChange={(v) => set('level', v)} /></div>
      <div className="field">Meta de treinos por semana<Choice options={DAYS} value={p.daysPerWeek} onChange={(v) => set('daysPerWeek', v)} /></div>
      <div className="field">Tempo por treino<Choice options={MINUTES} value={p.minutes} fmt={(v) => `${v} min`} onChange={(v) => set('minutes', v)} /></div>
      <div className="field">Onde treina<Choice options={LOCATIONS} value={p.location} onChange={(v) => set('location', v)} /></div>
      <div className="field">Equipamento disponível<MultiChoice options={EQUIP} value={p.equipment} onChange={(v) => set('equipment', v)} /></div>
      <label className="field">Prioridade muscular
        <input className="input" placeholder="Ex.: glúteos e posterior, braços…" value={p.focus} onChange={(e) => set('focus', e.target.value)} />
      </label>
      <label className="field">Lesões ou limitações
        <input className="input" placeholder="Ex.: dor no ombro direito, evitar impacto…" value={p.restrictions} onChange={(e) => set('restrictions', e.target.value)} />
      </label>
    </>
  )
}
