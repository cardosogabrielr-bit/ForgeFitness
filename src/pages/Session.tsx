import { CardioCard } from '../components/cardio'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, doneSets, lastSetsFor, sessionVolume, uid, type Session, type SetLog, setSplit, sideVal, writeSide, type Side } from '../db'
import { useMemo } from 'react'
import { SwapModal } from '../components/SwapModal'
import { sessionRewards } from '../gamification'
import { useGame } from '../hooks'
import { NumInput } from '../components/fields'
import { Ico, ExerciseInfo, ExercisePicker, fmtDuration, fmtKg, Icon, TierBadge, useExerciseMap, useRestTimer } from '../ui'

export default function SessionPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const timer = useRestTimer()
  const [s, setS] = useState<Session | null>(null)
  const [now, setNow] = useState(Date.now())
  const [picking, setPicking] = useState(false)
  const [swapIdx, setSwapIdx] = useState<number | null>(null)
  const [prev, setPrev] = useState<Record<string, SetLog[] | null>>({})
  const loaded = useRef(false)
  const game = useGame()
  const rewards = useMemo(() => (game && id ? sessionRewards(game.sessions, id, game.goal) : null), [game, id])

  useEffect(() => {
    db.sessions.get(id!).then((x) => {
      if (!x) return nav('/')
      if (x.forge && !x.finishedAt) return nav(`/forge/sessao/${x.id}`, { replace: true }) // treino FORGE em andamento
      setS(x); loaded.current = true
    })
  }, [id, nav])

  // Séries da última vez (referência ao lado)
  useEffect(() => {
    if (!s) return
    s.entries.forEach((e) => {
      if (e.exerciseId in prev) return
      lastSetsFor(e.exerciseId).then((l) => setPrev((p) => ({ ...p, [e.exerciseId]: s.finishedAt ? null : l })))
    })
  }, [s, prev])

  useEffect(() => {
    if (!s || !loaded.current) return
    const t = setTimeout(() => db.sessions.put({ ...s, updatedAt: Date.now() }), 250)
    return () => clearTimeout(t)
  }, [s])

  useEffect(() => {
    if (s?.finishedAt) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [s?.finishedAt])

  if (!s) return null
  const readOnly = !!s.finishedAt
  const total = s.entries.reduce((a, e) => a + e.sets.length, 0)
  const done = doneSets(s)
  const edit = (fn: (x: Session) => void) => setS((x) => { if (!x) return x; const c = structuredClone(x); fn(c); return c })

  const toggle = (ei: number, si: number) => {
    const entry = s.entries[ei]
    const willBeDone = !entry.sets[si].done
    edit((x) => { x.entries[ei].sets[si].done = willBeDone })
    if (willBeDone && entry.rest > 0) timer.start(entry.rest)
  }
  const setVal = (ei: number, si: number, k: 'reps' | 'load', v: number | null, side: Side = 'D') =>
    edit((x) => writeSide(x.entries[ei].sets[si], side, k, v))
  /** Liga/desliga esquerdo e direito separados e lembra a escolha para o exercício */
  const toggleSplit = (ei: number) => {
    const on = !s.entries[ei].split
    edit((x) => setSplit(x.entries[ei], on))
    db.exercises.update(s.entries[ei].exerciseId, { split: on, updatedAt: Date.now() }).catch(() => undefined)
  }

  const finish = async () => {
    if (done === 0 && !confirm('Nenhuma série marcada. Finalizar mesmo assim?')) return
    timer.stop()
    const final = { ...s, finishedAt: Date.now(), updatedAt: Date.now() }
    await db.sessions.put(final)
    setS(final)
    import('../cloud/analytics').then((m) => m.track('workout_complete', { mode: 'lista' }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const discard = async () => {
    if (!confirm(readOnly ? 'Excluir este treino do histórico?' : 'Descartar este treino?')) return
    timer.stop()
    loaded.current = false
    await db.sessions.delete(s.id)
    nav('/')
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="btn ghost sm" onClick={() => nav(-1)}><Icon.back /> Voltar</button>
        <div className="spacer" />
        <button className="btn ghost sm danger" onClick={discard}><Icon.trash /> {readOnly ? 'Excluir' : 'Descartar'}</button>
      </div>

      {!readOnly && (
        <button className="btn block" style={{ marginBottom: 12 }} onClick={() => nav(`/treino/${s.id}`)}>
          <Icon.play /> Voltar ao modo guiado (um exercício por vez)
        </button>
      )}
      <div className="page-head" style={{ marginTop: 0 }}>
        <div>
          <h1>{s.workoutName}</h1>
          <div className="sub">
            {readOnly
              ? `${new Date(s.startedAt).toLocaleDateString('pt-BR')} · ${fmtDuration(s.finishedAt! - s.startedAt)} · ${fmtKg(sessionVolume(s))}`
              : `${fmtDuration(now - s.startedAt)} · ${done}/${total} séries · ${fmtKg(sessionVolume(s))}`}
          </div>
        </div>
      </div>
      {readOnly && rewards && (
        <div className="card reward" style={{ marginBottom: 16, borderColor: 'var(--accent)' }}>
          <div className="small muted" style={{ fontWeight: 700 }}>{s.forge ? (s.forge.completed ? 'TREINO FORJADO' : 'MODO FORGE ENCERRADO ANTES DO FIM') : 'TREINO CONCLUÍDO'}</div>
          <div className="xp">
            {rewards.xp.total > 0 && <>+{rewards.xp.total.toLocaleString('pt-BR')} <span className="small">XP FOR</span></>}
            {rewards.xp.total > 0 && rewards.xp.cardio > 0 && ' · '}
            {rewards.xp.cardio > 0 && <>+{rewards.xp.cardio.toLocaleString('pt-BR')} <span className="small">XP VIG</span></>}
          </div>
          <div className="small muted">
            {[rewards.xp.base && `${rewards.xp.base} conclusão`, rewards.xp.sets && `${rewards.xp.sets} séries${rewards.xp.forgeSets ? ` (${rewards.xp.forgeSets} em dobro)` : ''}`, rewards.xp.volume && `${rewards.xp.volume} volume`, rewards.xp.prs && `${rewards.xp.prs} recordes`, rewards.xp.forgeBonus && `${rewards.xp.forgeBonus} bônus FORGE`, rewards.xp.cardioMin && `${rewards.xp.cardioMin} min de cardio`].filter(Boolean).join(' · ')}
          </div>
          {rewards.levelUp && <div className="tag accent" style={{ marginTop: 10 }}><Ico n="levelup" />Força subiu para o nível {rewards.level.level} · {rewards.level.rank.name}</div>}
          {rewards.vigUp && <div className="tag accent" style={{ marginTop: 10 }}><Ico n="levelup" />Fôlego subiu para o nível {rewards.vig.level} · {rewards.vig.rank.name}</div>}
          {rewards.xp.prNames.length > 0 && (
            <div className="small" style={{ marginTop: 10 }}><Ico n="trend" />Recorde em: {rewards.xp.prNames.map((x) => exMap.get(x)?.name).join(', ')}</div>
          )}
          {rewards.unlocked.length > 0 && (
            <div className="row wrap" style={{ justifyContent: 'center', marginTop: 12 }}>
              {rewards.unlocked.map((a) => <span key={a.id} className="tag accent">{a.icon} {a.name}</span>)}
            </div>
          )}
        </div>
      )}
      {!readOnly && <div className="progress-bar" style={{ marginBottom: 16 }}><div style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>}

      <div className="stack">
        {s.entries.map((e, ei) => {
          const ex = exMap.get(e.exerciseId)
          const last = prev[e.exerciseId]
          const allDone = e.sets.length > 0 && e.sets.every((x) => x.done)
          return (
            <div key={e.uid} className="card" style={allDone ? { borderColor: 'rgba(60,207,142,.4)' } : undefined}>
              <div className="row" style={{ marginBottom: 4 }}>
                <h3 className="spacer">{ex?.name ?? 'Exercício removido'}</h3>
                <TierBadge tier={ex?.tier} />
                {!readOnly && !e.cardio && (
                  <button className={'chip side-chip' + (e.split ? ' on' : '')} onClick={() => toggleSplit(ei)}
                    title="Registrar lado esquerdo e direito separados">E | D</button>
                )}
                {!readOnly && e.sets.some((x) => !x.done) && (
                  <button className="btn icon sm ghost" aria-label="Trocar exercício" title="Máquina ocupada? Trocar" onClick={() => setSwapIdx(ei)}><Icon.swap /></button>
                )}
                {!readOnly && (
                  <button className="btn icon sm ghost" aria-label="Remover exercício"
                    onClick={() => confirm('Remover exercício deste treino?') && edit((x) => { x.entries.splice(ei, 1) })}><Icon.x /></button>
                )}
              </div>
              <div className="small muted" style={{ marginBottom: 12 }}>
                Meta: {e.sets.length}× {e.targetReps} · descanso {e.rest}s
                {last && ` · última: ${last.map((l) => `${l.load ?? 0}kg×${l.reps ?? 0}${l.left ? ` / E ${l.left.load ?? 0}kg×${l.left.reps ?? 0}` : ''}`).join(', ')}`}
              </div>
              {ex && (ex.catalog || ex.notes || ex.settings) && (
                <details className="how" style={{ marginBottom: 12 }}>
                  <summary>{ex.settings ? 'Ajustes e execução ▾' : 'Como executar ▾'}</summary>
                  <ExerciseInfo ex={ex} />
                  {ex.catalog && ex.notes && <p className="small" style={{ marginBottom: 0 }}><Ico n="note" />{ex.notes}</p>}
                </details>
              )}
              {e.cardio && <div style={{ marginBottom: 10 }}><CardioCard c={e.cardio} /></div>}
              <div className="set-head" style={{ marginBottom: 6 }}><span>#</span><span>{e.cardio ? '—' : 'kg'}</span><span>{e.cardio ? 'min' : 'reps'}</span><span>✓</span></div>
              <div className="stack" style={{ gap: 8 }}>
                {e.sets.map((set, si) => (
                  <div key={si} className={e.split ? 'set-pair' + (set.done ? ' done' : '') : undefined}>
                    {(e.split ? (['D', 'E'] as Side[]) : (['D'] as Side[])).map((side, k) => (
                      <div key={side} className={'set-row' + (set.done ? ' done' : '')}>
                        <span className="n">{k === 0 ? si + 1 : ''}{e.split && <small className={'side-tag ' + side}>{side}</small>}</span>
                        <NumInput className="input" decimal value={sideVal(set, side, 'load')} placeholder="0"
                          disabled={readOnly} onValue={(v) => setVal(ei, si, 'load', v, side)} aria-label={`Carga${e.split ? (side === 'D' ? ' direito' : ' esquerdo') : ''}`} />
                        <NumInput className="input" decimal={!!e.cardio} value={sideVal(set, side, 'reps')} placeholder="0"
                          disabled={readOnly} onValue={(v) => setVal(ei, si, 'reps', v, side)} aria-label={`Repetições${e.split ? (side === 'D' ? ' direito' : ' esquerdo') : ''}`} />
                        {k === 0
                          ? <button className={'check' + (set.done ? ' on' : '')} disabled={readOnly} onClick={() => toggle(ei, si)} aria-label="Concluir série"><Icon.check /></button>
                          : <span />}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {!readOnly && (
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn sm ghost" onClick={() => edit((x) => {
                    const sets = x.entries[ei].sets; const l = sets[sets.length - 1]
                    sets.push({ reps: l?.reps ?? null, load: l?.load ?? null, done: false, ...(x.entries[ei].split ? { left: { reps: l?.left?.reps ?? l?.reps ?? null, load: l?.left?.load ?? l?.load ?? null } } : {}) })
                  })}><Icon.plus /> Série</button>
                  {e.sets.length > 1 && (
                    <button className="btn sm ghost" onClick={() => edit((x) => { x.entries[ei].sets.pop() })}>− Série</button>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {!readOnly && (
          <>
            <button className="btn block" onClick={() => setPicking(true)}><Icon.plus /> Exercício extra</button>
            <button className="btn ok block" style={{ minHeight: 52, fontSize: '1.05rem' }} onClick={finish}><Icon.check /> Finalizar treino</button>
          </>
        )}
        {readOnly && <button className="btn block" onClick={async () => {
          // anúncio em tela cheia só logo após concluir (não ao rever treinos antigos)
          if (s.finishedAt && Date.now() - s.finishedAt < 30 * 60 * 1000) await (await import('../ads')).maybeShowInterstitial()
          nav('/')
        }}>Concluído — voltar ao início</button>}
      </div>
      <div style={{ height: 110 }} />

      {swapIdx != null && (
        <SwapModal session={s} entryIdx={swapIdx} onClose={() => setSwapIdx(null)}
          onSwapped={(next) => { setS(next); setSwapIdx(null) }} />
      )}
      {picking && (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(ids) => {
            edit((x) => ids.forEach((exerciseId) => x.entries.push({
              uid: uid(), exerciseId, targetReps: '10', rest: 90,
              sets: Array.from({ length: 3 }, () => ({ reps: null, load: null, done: false })),
            })))
            setPicking(false)
          }}
        />
      )}
    </>
  )
}
