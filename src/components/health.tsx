import type { Health, Injury } from '../db'
import { Ico } from '../ui'
import { Choice, MultiChoice } from './fields'

export const REGIONS = ['Pescoço', 'Ombro esq.', 'Ombro dir.', 'Cotovelo', 'Punho / mão', 'Costas (alta)', 'Lombar', 'Quadril', 'Joelho esq.', 'Joelho dir.', 'Tornozelo / pé', 'Outro'] as const
export const KINDS = ['Dor', 'Lesão', 'Cirurgia', 'Limitação'] as const
export const TRIGGERS = ['Agachar', 'Levantar peso do chão', 'Empurrar acima da cabeça', 'Empurrar à frente', 'Puxar', 'Girar o tronco', 'Impacto / corrida', 'Ficar muito tempo parado'] as const
export const SECONDARY_GOALS = ['Força', 'Hipertrofia', 'Emagrecimento', 'Condicionamento', 'Mobilidade', 'Postura', 'Saúde e longevidade', 'Desempenho no esporte'] as const

/** Prontidão para atividade física (baseado no PAR-Q) */
export const PARQ = [
  { id: 'coracao', q: 'Algum médico já disse que você tem problema no coração ou pressão alta?' },
  { id: 'peito', q: 'Sente dor no peito em repouso, no dia a dia ou ao se exercitar?' },
  { id: 'tontura', q: 'Já perdeu o equilíbrio por tontura ou desmaiou nos últimos 12 meses?' },
  { id: 'cronica', q: 'Tem outra condição crônica (ex.: diabetes, asma, problema articular sério)?' },
  { id: 'remedio', q: 'Usa medicamento para alguma condição crônica?' },
  { id: 'osso', q: 'Tem problema ósseo ou articular que pode piorar com exercício?' },
  { id: 'gestante', q: 'Está gestante ou teve bebê nos últimos 6 meses?' },
] as const

export const emptyHealth = (): Health => ({ injuries: [], parq: [] })

/** Lista de lesões/dores por região do corpo */
export function InjuriesEditor({ value, onChange }: { value: Injury[]; onChange: (v: Injury[]) => void }) {
  const selected = value.map((i) => i.region)
  const toggle = (regions: string[]) => {
    const keep = value.filter((i) => regions.includes(i.region))
    const add = regions.filter((r) => !selected.includes(r)).map((region): Injury => ({ region, kind: 'Dor', status: 'atual', pain: 3, triggers: [] }))
    onChange([...keep, ...add])
  }
  const upd = (i: number, patch: Partial<Injury>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  return (
    <div className="stack">
      <div className="field">Onde?<MultiChoice options={REGIONS} value={selected} onChange={toggle} /></div>
      {!value.length && <p className="small muted" style={{ margin: 0 }}>Nenhuma? Ótimo — é só continuar.</p>}
      {value.map((inj, i) => (
        <div key={inj.region} className="card stack" style={{ background: 'var(--card-2)' }}>
          <strong>{inj.region}</strong>
          <div className="field">Tipo<Choice options={KINDS} value={inj.kind as typeof KINDS[number]} onChange={(v) => upd(i, { kind: v })} /></div>
          <div className="field">Situação<Choice options={['atual', 'recuperado'] as const} value={inj.status} onChange={(v) => upd(i, { status: v })} fmt={(v) => (v === 'atual' ? 'Ainda incomoda' : 'Já recuperado')} /></div>
          {inj.status === 'atual' && (
            <label className="field">Intensidade da dor: <strong>{inj.pain ?? 0}/10</strong>
              <input type="range" min={0} max={10} value={inj.pain ?? 0} onChange={(e) => upd(i, { pain: Number(e.target.value) })} />
            </label>
          )}
          <div className="field">Piora quando…<MultiChoice options={TRIGGERS} value={inj.triggers ?? []} onChange={(v) => upd(i, { triggers: v })} /></div>
          <label className="field">Detalhes (opcional)
            <input className="input" placeholder="Ex.: tendinite, operado em 2023, liberado pelo médico…" value={inj.note ?? ''} onChange={(e) => upd(i, { note: e.target.value })} />
          </label>
        </div>
      ))}
    </div>
  )
}

/** Questionário de prontidão (PAR-Q) */
export function ParqEditor({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="stack">
      {PARQ.map((x) => {
        const yes = value.includes(x.id)
        return (
          <div key={x.id} className="stack" style={{ gap: 6 }}>
            <div className="small">{x.q}</div>
            <Choice options={['Não', 'Sim'] as const} value={yes ? 'Sim' : 'Não'}
              onChange={(v) => onChange(v === 'Sim' ? [...value.filter((y) => y !== x.id), x.id] : value.filter((y) => y !== x.id))} />
          </div>
        )
      })}
      {value.length > 0 && (
        <div className="tip"><Ico n="warning" />Recomendamos conversar com um médico antes de aumentar a intensidade dos treinos. A IA vai montar fichas mais conservadoras.</div>
      )}
    </div>
  )
}

/** Objetivos em detalhe e preferências */
export function GoalsDetailEditor({ h, set, weightGoal, setWeightGoal, focus, setFocus }: {
  h: Health; set: (patch: Partial<Health>) => void
  weightGoal?: number; setWeightGoal: (v?: number) => void; focus: string; setFocus: (v: string) => void
}) {
  const num = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')))
  return (
    <div className="stack">
      <div className="field">Objetivos secundários<MultiChoice options={SECONDARY_GOALS} value={h.secondaryGoals ?? []} onChange={(v) => set({ secondaryGoals: v })} /></div>
      <div className="grid-2">
        <label className="field">Meta de peso (kg)<input className="input" type="number" inputMode="decimal" step="0.1" value={weightGoal ?? ''} onChange={(e) => setWeightGoal(num(e.target.value))} /></label>
        <label className="field">Até quando?<input className="input" type="date" value={h.targetDate ?? ''} onChange={(e) => set({ targetDate: e.target.value || undefined })} /></label>
      </div>
      <label className="field">Músculos que quer priorizar<input className="input" placeholder="Ex.: glúteos, costas, braços…" value={focus} onChange={(e) => setFocus(e.target.value)} /></label>
      <label className="field">Por que quer treinar? (motivação)<input className="input" placeholder="Ex.: ter mais disposição, voltar a jogar futebol…" value={h.motivation ?? ''} onChange={(e) => set({ motivation: e.target.value })} /></label>
      <label className="field">Pratica algum esporte?<input className="input" placeholder="Ex.: corrida 2x por semana, futebol aos sábados…" value={h.sports ?? ''} onChange={(e) => set({ sports: e.target.value })} /></label>
      <div className="grid-2">
        <label className="field">Exercícios que gosta<input className="input" placeholder="Ex.: supino, remada…" value={h.likes ?? ''} onChange={(e) => set({ likes: e.target.value })} /></label>
        <label className="field">Exercícios que quer evitar<input className="input" placeholder="Ex.: burpee, terra…" value={h.avoid ?? ''} onChange={(e) => set({ avoid: e.target.value })} /></label>
      </div>
    </div>
  )
}

/** Gaveta (seção recolhível) */
export function Drawer({ title, sub, open, children }: { title: string; sub?: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="drawer" open={open}>
      <summary>
        <div className="spacer">
          <div className="drawer-title">{title}</div>
          {sub && <div className="small muted">{sub}</div>}
        </div>
        <span className="drawer-chev" aria-hidden>›</span>
      </summary>
      <div className="drawer-body stack">{children}</div>
    </details>
  )
}
