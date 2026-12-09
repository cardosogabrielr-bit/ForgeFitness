import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DEFAULT_PROFILE, getProfile, saveProfile, type Profile } from '../db'
import { generateFree, savePlan, type FreeStatus, type GenerateResult } from '../ai'
import { FreeAiCard } from '../components/FreeAi'
import { TrainingFields } from '../components/fields'
import { Icon, TierBadge, useExerciseMap } from '../ui'

export default function AiBuilder() {
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const [p, setP] = useState<Profile | null>(null)
  const [extra, setExtra] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<GenerateResult | null>(null)
  const [makeActive, setMakeActive] = useState(true)
  const [free, setFree] = useState<FreeStatus | null>(null)
  const onFree = useCallback((s: FreeStatus | null) => setFree(s), [])
  const previewRef = useRef<HTMLDivElement>(null)

  useEffect(() => { getProfile().then((x) => setP(x ?? DEFAULT_PROFILE)) }, [])
  useEffect(() => { if (result) previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [result])

  if (!p) return null
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => (x ? { ...x, [k]: v } : x))

  const generate = async () => {
    if (!free?.podeGerar) return
    setLoading(true); setError(''); setResult(null)
    await saveProfile(p) // as respostas aqui atualizam o perfil, que vai no contexto da IA
    try {
      const r = await generateFree(extra); setResult(r); setFree(r.estado)
      import('../cloud/analytics').then((m) => m.track('ai_plan_generated', { provider: r.estado.admin ? 'conta-liberada' : 'gratis' }))
    }
    catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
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
        <FreeAiCard onStatus={onFree} />

        <div className="card stack">
          <h3>Seu treino</h3>
          <p className="small muted" style={{ margin: 0 }}>Respostas vindas do seu perfil. Mudanças aqui também atualizam o perfil.</p>
          <TrainingFields p={p} set={set} />
          <label className="field">Pedido para esta ficha (opcional)
            <textarea className="input" placeholder="Ex.: quero terminar todo treino com abdômen, evitar terra convencional…" value={extra} onChange={(e) => setExtra(e.target.value)} />
          </label>
          <button className="btn primary block" style={{ minHeight: 52 }} disabled={!free?.podeGerar || loading} onClick={generate}>
            {loading ? 'Montando sua ficha…' : result ? 'Gerar outra versão' : '✨ Montar ficha'}
          </button>
          {free && !free.podeGerar && !free.limite && <p className="small muted" style={{ margin: 0 }}>Assista aos vídeos acima para liberar a ficha.</p>}
          {error && <div className="tip" style={{ background: 'rgba(255,92,108,.14)', color: 'var(--danger)' }}>{error}</div>}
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
