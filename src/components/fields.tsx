import { useEffect, useState } from 'react'
import { loadAiConfig, PROVIDERS, saveAiConfig, type AiConfig, type Provider } from '../ai'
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

/** Cartão de configuração da chave de IA */
export function AiKeyCard({ onChange }: { onChange?: (cfg: AiConfig | null) => void }) {
  const [cfg, setCfg] = useState<AiConfig | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<AiConfig>({ provider: 'anthropic', apiKey: '', model: PROVIDERS.anthropic.model })

  useEffect(() => {
    loadAiConfig().then((c) => { setCfg(c); onChange?.(c); if (c) setDraft(c); else setEditing(true) })
  }, [onChange])

  const save = async () => {
    const c = { ...draft, apiKey: draft.apiKey.trim(), model: draft.model.trim() || PROVIDERS[draft.provider].model }
    await saveAiConfig(c); setCfg(c); setEditing(false); onChange?.(c)
  }
  const remove = async () => {
    await saveAiConfig(null); setCfg(null); onChange?.(null)
    setDraft({ provider: 'anthropic', apiKey: '', model: PROVIDERS.anthropic.model }); setEditing(true)
  }

  return (
    <div className="card stack">
      <h3>Sua chave de IA</h3>
      {!editing && cfg ? (
        <div className="row wrap">
          <span className="tag accent">{PROVIDERS[cfg.provider].label}</span>
          <span className="small muted">{cfg.model} · chave ••••{cfg.apiKey.slice(-4)}</span>
          <div className="spacer" />
          <button className="btn sm" onClick={() => setEditing(true)}>Alterar</button>
          <button className="btn sm ghost danger" onClick={remove}>Remover</button>
        </div>
      ) : (
        <>
          <Choice<Provider> options={['anthropic', 'openai', 'gemini', 'deepseek']} value={draft.provider}
            fmt={(p) => PROVIDERS[p].label}
            onChange={(p) => setDraft({ ...draft, provider: p, model: PROVIDERS[p].model })} />
          <label className="field">Chave de API
            <input className="input" type="password" autoComplete="off" placeholder={PROVIDERS[draft.provider].keyHint}
              value={draft.apiKey} onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })} />
          </label>
          <label className="field">Modelo
            <input className="input" value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} />
          </label>
          <p className="small muted" style={{ margin: 0 }}>
            Gere sua chave em <a href={PROVIDERS[draft.provider].keyUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>
              {new URL(PROVIDERS[draft.provider].keyUrl).host}</a>. A chave fica salva só neste aparelho e é enviada
            apenas ao provedor escolhido. O uso é cobrado na sua conta do provedor.
          </p>
          <div className="row">
            <button className="btn primary" disabled={draft.apiKey.trim().length < 10} onClick={save}>Salvar chave</button>
            {cfg && <button className="btn ghost" onClick={() => { setDraft(cfg); setEditing(false) }}>Cancelar</button>}
          </div>
        </>
      )}
    </div>
  )
}
