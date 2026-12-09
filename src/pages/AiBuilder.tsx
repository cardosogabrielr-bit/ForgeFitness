import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DEFAULT_PROFILE, getProfile, saveProfile, type Profile } from '../db'
import { buildPrompt, generateFree, generatePlan, savePlan, type AiConfig, type FreeStatus, type GenerateResult } from '../ai'
import { rewardedAvailable } from '../ads'
import { FreeAiCard } from '../components/FreeAi'
import { AiKeyCard, TrainingFields } from '../components/fields'
import { Icon, TierBadge, useExerciseMap } from '../ui'

export default function AiBuilder() {
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const [cfg, setCfg] = useState<AiConfig | null>(null)
  const [p, setP] = useState<Profile | null>(null)
  const [extra, setExtra] = useState('')
  const [loading, setLoading] = useState(false)
  const [retrying, setRetrying] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<GenerateResult | null>(null)
  const [makeActive, setMakeActive] = useState(true)
  const [prompt, setPrompt] = useState<string | null>(null)
  const [free, setFree] = useState<FreeStatus | null>(null)
  const onFree = useCallback((s: FreeStatus | null) => setFree(s), [])
  // Sem chave própria no app Android → plano grátis (vídeos)
  const freeMode = !cfg && rewardedAvailable
  const previewRef = useRef<HTMLDivElement>(null)

  useEffect(() => { getProfile().then((x) => setP(x ?? DEFAULT_PROFILE)) }, [])
  useEffect(() => { if (result) previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [result])
  const onCfg = useCallback((c: AiConfig | null) => setCfg(c), [])

  if (!p) return null
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => (x ? { ...x, [k]: v } : x))

  const generate = async () => {
    if (!cfg && !(freeMode && free?.podeGerar)) return
    setLoading(true); setError(''); setResult(null)
    await saveProfile(p) // as respostas aqui atualizam o perfil, que vai no contexto da IA
    try {
      if (cfg) setResult(await generatePlan(cfg, extra, setRetrying))
      else { const r = await generateFree(extra); setResult(r); setFree(r.estado) }
      import('../cloud/analytics').then((m) => m.track('ai_plan_generated', { provider: cfg?.provider ?? 'gratis' }))
    }
    catch (e) { setError((e as Error).message) }
    finally { setLoading(false); setRetrying(null) }
  }
  const showPrompt = async () => {
    if (prompt) return setPrompt(null)
    await saveProfile(p)
    const r = await buildPrompt(extra)
    setPrompt(`# SYSTEM\n\n${r.system}\n\n# USER\n\n${r.user}`)
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn ghost sm" onClick={() => nav('/fichas')}><Icon.back /> Fichas</button>
      </div>
      <div className="page-head" style={{ marginTop: 0 }}>
        <div>
          <h1>Montar com IA</h1>
          <div className="sub">A IA usa seu perfil, seu histórico e só os exercícios da biblioteca.</div>
        </div>
      </div>

      <div className="stack">
        {freeMode && <FreeAiCard onStatus={onFree} />}
        <AiKeyCard onChange={onCfg} />

        <div className="card stack">
          <h3>Seu treino</h3>
          <p className="small muted" style={{ margin: 0 }}>Respostas vindas do seu perfil. Mudanças aqui também atualizam o perfil.</p>
          <TrainingFields p={p} set={set} />
          <label className="field">Pedido para esta ficha (opcional)
            <textarea className="input" placeholder="Ex.: quero terminar todo treino com abdômen, evitar terra convencional…" value={extra} onChange={(e) => setExtra(e.target.value)} />
          </label>
          <button className="btn primary block" style={{ minHeight: 52 }} disabled={(!cfg && !(freeMode && free?.podeGerar)) || loading} onClick={generate}>
            {loading ? (retrying ?? 'Montando sua ficha…') : result ? 'Gerar outra versão' : '✨ Montar ficha'}
          </button>
          {!cfg && !freeMode && <p className="small muted" style={{ margin: 0 }}>Salve uma chave de IA acima para continuar.</p>}
          {freeMode && !free?.podeGerar && <p className="small muted" style={{ margin: 0 }}>Assista aos vídeos acima para liberar a ficha (ou use sua própria chave de IA).</p>}
          {error && <div className="tip" style={{ background: 'rgba(255,92,108,.14)', color: 'var(--danger)' }}>{error}</div>}
          <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={showPrompt}>
            {prompt ? 'Ocultar' : 'Ver'} o que é enviado à IA
          </button>
          {prompt && <pre className="prompt">{prompt}</pre>}
        </div>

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
            <button className="btn ok block" style={{ minHeight: 52 }} onClick={async () => nav(`/fichas/${await savePlan(result.plan, makeActive)}`)}>
              <Icon.check /> Salvar ficha e editar
            </button>
            <p className="small muted" style={{ margin: 0 }}>
              Sugestão gerada por IA: revise antes de treinar e, em caso de lesão ou condição de saúde, confirme com um profissional.
            </p>
          </div>
        )}
      </div>
    </>
  )
}
