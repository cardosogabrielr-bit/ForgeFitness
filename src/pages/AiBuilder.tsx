import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db'
import {
  generatePlan, loadAiConfig, PROVIDERS, saveAiConfig, savePlan,
  type AiConfig, type AiRequest, type GenerateResult, type Provider,
} from '../ai'
import { Icon, TierBadge, useExerciseMap } from '../ui'

const GOALS = ['Hipertrofia', 'Força', 'Emagrecimento e condicionamento', 'Saúde e mobilidade']
const LEVELS = ['Iniciante', 'Intermediário', 'Avançado']
const EQUIP = ['Barra', 'Halteres', 'Máquina', 'Polia', 'Smith', 'Peso corporal', 'Kettlebell', 'Elástico']
const DEFAULT_REQ: AiRequest = {
  goal: 'Hipertrofia', level: 'Intermediário', daysPerWeek: 4, minutes: 60,
  equipment: [...EQUIP.slice(0, 6)], focus: '', restrictions: '', extra: '',
}

function Choice<T extends string | number>({ options, value, onChange, fmt }: { options: T[]; value: T; onChange: (v: T) => void; fmt?: (v: T) => string }) {
  return (
    <div className="row wrap">
      {options.map((o) => (
        <button key={String(o)} type="button" className={'chip' + (o === value ? ' on' : '')} onClick={() => onChange(o)}>{fmt ? fmt(o) : o}</button>
      ))}
    </div>
  )
}

export default function AiBuilder() {
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const [cfg, setCfg] = useState<AiConfig | null>(null)
  const [editingKey, setEditingKey] = useState(false)
  const [draft, setDraft] = useState<AiConfig>({ provider: 'anthropic', apiKey: '', model: PROVIDERS.anthropic.model })
  const [req, setReq] = useState<AiRequest>(DEFAULT_REQ)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<GenerateResult | null>(null)
  const [makeActive, setMakeActive] = useState(true)
  const previewRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (result) previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [result])

  useEffect(() => {
    loadAiConfig().then((c) => { setCfg(c); if (c) setDraft(c); else setEditingKey(true) })
    db.meta.get('aiRequest').then((r) => r && setReq({ ...DEFAULT_REQ, ...(r.value as AiRequest) }))
  }, [])

  const set = <K extends keyof AiRequest>(k: K, v: AiRequest[K]) => setReq((r) => ({ ...r, [k]: v }))
  const toggleEquip = (e: string) => set('equipment', req.equipment.includes(e) ? req.equipment.filter((x) => x !== e) : [...req.equipment, e])

  const saveKey = async () => {
    const c = { ...draft, apiKey: draft.apiKey.trim(), model: draft.model.trim() || PROVIDERS[draft.provider].model }
    await saveAiConfig(c); setCfg(c); setEditingKey(false)
  }
  const removeKey = async () => {
    await saveAiConfig(null); setCfg(null)
    setDraft({ provider: 'anthropic', apiKey: '', model: PROVIDERS.anthropic.model }); setEditingKey(true)
  }

  const generate = async () => {
    if (!cfg) return
    setLoading(true); setError(''); setResult(null)
    await db.meta.put({ key: 'aiRequest', value: req })
    try { setResult(await generatePlan(cfg, req)) }
    catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
  }

  const save = async () => {
    if (!result) return
    nav(`/fichas/${await savePlan(result.plan, makeActive)}`)
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn ghost sm" onClick={() => nav('/fichas')}><Icon.back /> Fichas</button>
      </div>
      <div className="page-head" style={{ marginTop: 0 }}>
        <div>
          <h1>Montar com IA</h1>
          <div className="sub">A IA monta a ficha usando só os exercícios da sua biblioteca.</div>
        </div>
      </div>

      <div className="stack">
        {/* Chave */}
        <div className="card stack">
          <h3>Sua chave de IA</h3>
          {!editingKey && cfg ? (
            <div className="row wrap">
              <span className="tag accent">{PROVIDERS[cfg.provider].label}</span>
              <span className="small muted">{cfg.model} · chave ••••{cfg.apiKey.slice(-4)}</span>
              <div className="spacer" />
              <button className="btn sm" onClick={() => setEditingKey(true)}>Alterar</button>
              <button className="btn sm ghost danger" onClick={removeKey}>Remover</button>
            </div>
          ) : (
            <>
              <Choice<Provider> options={['anthropic', 'openai', 'gemini']} value={draft.provider}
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
                <button className="btn primary" disabled={draft.apiKey.trim().length < 10} onClick={saveKey}>Salvar chave</button>
                {cfg && <button className="btn ghost" onClick={() => { setDraft(cfg); setEditingKey(false) }}>Cancelar</button>}
              </div>
            </>
          )}
        </div>

        {/* Pedido */}
        <div className="card stack">
          <h3>Seu treino</h3>
          <div className="field">Objetivo<Choice options={GOALS} value={req.goal} onChange={(v) => set('goal', v)} /></div>
          <div className="field">Nível<Choice options={LEVELS} value={req.level} onChange={(v) => set('level', v)} /></div>
          <div className="field">Dias por semana<Choice options={[2, 3, 4, 5, 6]} value={req.daysPerWeek} onChange={(v) => set('daysPerWeek', v)} /></div>
          <div className="field">Tempo por treino<Choice options={[30, 45, 60, 75, 90]} value={req.minutes} fmt={(v) => `${v} min`} onChange={(v) => set('minutes', v)} /></div>
          <div className="field">Equipamento disponível
            <div className="row wrap">
              {EQUIP.map((e) => (
                <button key={e} type="button" className={'chip' + (req.equipment.includes(e) ? ' on' : '')} onClick={() => toggleEquip(e)}>{e}</button>
              ))}
            </div>
          </div>
          <label className="field">Prioridade muscular (opcional)
            <input className="input" placeholder="Ex.: glúteos e posterior, braços…" value={req.focus} onChange={(e) => set('focus', e.target.value)} />
          </label>
          <label className="field">Lesões ou limitações (opcional)
            <input className="input" placeholder="Ex.: dor no ombro direito, evitar impacto…" value={req.restrictions} onChange={(e) => set('restrictions', e.target.value)} />
          </label>
          <label className="field">Observações (opcional)
            <textarea className="input" placeholder="Ex.: treino em casa às terças, quero terminar com abdômen…" value={req.extra} onChange={(e) => set('extra', e.target.value)} />
          </label>
          <button className="btn primary block" style={{ minHeight: 52 }} disabled={!cfg || editingKey || loading} onClick={generate}>
            {loading ? 'Montando sua ficha…' : result ? 'Gerar outra versão' : '✨ Montar ficha'}
          </button>
          {!cfg && <p className="small muted" style={{ margin: 0 }}>Salve uma chave de IA acima para continuar.</p>}
          {error && <div className="tip" style={{ background: 'rgba(255,92,108,.14)', color: 'var(--danger)' }}>{error}</div>}
        </div>

        {/* Prévia */}
        {result && (
          <div ref={previewRef} className="card stack" style={{ borderColor: 'var(--accent)', scrollMarginTop: 16 }}>
            <h2>{result.plan.name}</h2>
            {result.plan.notes && <p className="small" style={{ margin: 0 }}>{result.plan.notes}</p>}
            {result.dropped.length > 0 && (
              <p className="small muted" style={{ margin: 0 }}>{result.dropped.length} sugestão(ões) fora do catálogo foram descartadas.</p>
            )}
            {result.plan.workouts.map((w, i) => (
              <div key={i} className="item-row">
                <h3 style={{ marginBottom: 8 }}>{w.name}</h3>
                <div className="list">
                  {w.items.map((it, j) => {
                    const ex = exMap.get(it.exerciseId)
                    return (
                      <div key={j} className="list-item" style={{ padding: '8px 0' }}>
                        <div className="spacer">
                          <div style={{ fontWeight: 600 }}>{ex?.name}</div>
                          <div className="small muted">{it.sets}× {it.reps} · pausa {it.rest}s{it.notes ? ` · ${it.notes}` : ''}</div>
                        </div>
                        <TierBadge tier={ex?.tier} />
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
            <label className="row small muted" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={makeActive} onChange={(e) => setMakeActive(e.target.checked)} /> Tornar esta a ficha ativa
            </label>
            <button className="btn ok block" style={{ minHeight: 52 }} onClick={save}><Icon.check /> Salvar ficha e editar</button>
            <p className="small muted" style={{ margin: 0 }}>
              Sugestão gerada por IA: revise antes de treinar e, em caso de lesão ou condição de saúde, confirme com um profissional.
            </p>
          </div>
        )}
      </div>
    </>
  )
}
