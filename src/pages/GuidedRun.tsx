import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, DEFAULT_FORGE, doneSets, lastSetsFor, loadSuggestion, sessionVolume, type ForgeConfig, type Session, type SetLog, setSplit, sideVal, writeSide, type Side } from '../db'
import { NumInput } from '../components/fields'
import { Ico, ExerciseInfo, fmtDuration, fmtKg, Icon, TierBadge, useExerciseMap } from '../ui'
import { keepAwake, sfx, unlockAudio, vibrate } from '../forge/sound'
import { SwapModal } from '../components/SwapModal'
import { CardioRunner } from '../components/cardio'
import { cardioSummary } from '../cardio'
import { track } from '../cloud/analytics'

/* Treino guiado: um exercício por vez, sem a pressão de foco do modo FORGE. */

const firstOpen = (s: Session) => {
  const i = s.entries.findIndex((e) => e.sets.some((x) => !x.done))
  return i < 0 ? Math.max(0, s.entries.length - 1) : i
}

export default function GuidedRun() {
  const { id } = useParams()
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const [s, setS] = useState<Session | null>(null)
  const [cur, setCur] = useState(0)
  const [rest, setRest] = useState<{ end: number; total: number; paused?: number; then?: number } | null>(null)
  const [now, setNow] = useState(Date.now())
  const [last, setLast] = useState<Record<string, SetLog[] | null>>({})
  const [transition, setTransition] = useState<string | null>(null)
  const [swapping, setSwapping] = useState(false)
  const sRef = useRef<Session | null>(null)
  const lastTick = useRef(-1)
  const audioReady = useRef(false)

  const save = useCallback((next: Session) => {
    sRef.current = next; setS(next)
    db.sessions.put({ ...next, updatedAt: Date.now() })
  }, [])

  useEffect(() => {
    db.sessions.get(id!).then((x) => {
      if (!x) return nav('/', { replace: true })
      if (x.forge && !x.finishedAt) return nav(`/forge/sessao/${x.id}`, { replace: true })
      if (x.finishedAt) return nav(`/sessao/${x.id}`, { replace: true })
      sRef.current = x; setS(x); setCur(firstOpen(x))
    })
  }, [id, nav])

  useEffect(() => { keepAwake(true); return () => { keepAwake(false) } }, [])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])

  // Desempenho da última vez (para referência e sugestão de carga)
  useEffect(() => {
    s?.entries.forEach((e) => {
      if (e.exerciseId in last) return
      lastSetsFor(e.exerciseId).then((l) => setLast((p) => ({ ...p, [e.exerciseId]: l })))
    })
  }, [s, last])

  // Timer de descanso: bipes nos 3 últimos segundos e aviso no fim
  useEffect(() => {
    if (!rest || rest.paused != null) return
    const left = Math.ceil((rest.end - now) / 1000)
    if (left !== lastTick.current) {
      lastTick.current = left
      if (left <= 3 && left >= 1) sfx.tick()
    }
    if (now >= rest.end) {
      sfx.go(); vibrate([200, 100, 200])
      if (rest.then != null) { setCur(rest.then); setTransition(null) }
      setRest(null)
    }
  }, [now, rest])

  const entry = s?.entries[cur]
  const ex = entry ? exMap.get(entry.exerciseId) : undefined
  const setIdx = entry ? entry.sets.findIndex((x) => !x.done) : -1
  const allDone = !!s && s.entries.every((e) => e.sets.every((x) => x.done))
  const suggestion = useMemo(
    () => (entry ? loadSuggestion(last[entry.exerciseId] ?? null, entry.targetReps, ex?.equipment) : null),
    [entry, last, ex],
  )
  if (!s || !entry) return null

  const totalSets = s.entries.reduce((a, e) => a + e.sets.length, 0)
  const done = doneSets(s)
  const edit = (fn: (x: Session) => void) => { const c = structuredClone(sRef.current!); fn(c); save(c) }
  const setVal = (si: number, k: 'load' | 'reps', v: number | null, side: Side = 'D') => edit((x) => writeSide(x.entries[cur].sets[si], side, k, v))
  const toggleSplit = () => {
    const on = !entry.split
    edit((x) => setSplit(x.entries[cur], on))
    db.exercises.update(entry.exerciseId, { split: on, updatedAt: Date.now() }).catch(() => undefined)
  }
  const step = (si: number, k: 'load' | 'reps', d: number, side: Side = 'D') => {
    const v = sideVal(entry.sets[si], side, k) ?? 0
    setVal(si, k, Math.max(0, Math.round((v + d) * 10) / 10), side)
  }
  const ensureAudio = () => { if (!audioReady.current) { unlockAudio({ sound: true, voice: false }); audioReady.current = true } }

  const executed = () => {
    ensureAudio()
    if (setIdx < 0) return
    const si = setIdx
    edit((x) => {
      const e = x.entries[cur]; e.sets[si].done = true
      const nx = e.sets[si + 1]
      if (nx && !nx.done && nx.load == null) nx.load = e.sets[si].load // leva a carga para a próxima série
      if (nx && !nx.done && e.split && nx.left?.load == null) nx.left = { reps: nx.left?.reps ?? e.sets[si].left?.reps ?? null, load: e.sets[si].left?.load ?? null }
    })
    sfx.ok(); vibrate(80)
    const exerciseDone = si === entry.sets.length - 1 || entry.sets.every((x, i) => i === si || x.done)
    if (!exerciseDone) { setRest({ end: Date.now() + entry.rest * 1000, total: entry.rest }); lastTick.current = -1; return }
    // Exercício concluído → descanso e avanço automático para o próximo pendente
    const next = sRef.current!.entries.findIndex((e, i) => i !== cur && e.sets.some((x) => !x.done))
    if (next < 0) { setRest(null); return }
    setTransition(exMap.get(s.entries[next].exerciseId)?.name ?? 'próximo exercício')
    setRest({ end: Date.now() + entry.rest * 1000, total: entry.rest, then: next }); lastTick.current = -1
  }

  const finishCardio = (minutes: number) => {
    edit((x) => { x.entries[cur].sets = [{ reps: minutes, load: null, done: true }] })
    sfx.ok(); vibrate(80)
    const next = sRef.current!.entries.findIndex((e, i) => i !== cur && e.sets.some((x) => !x.done))
    if (next >= 0) go(next)
  }

  const undo = (si: number) => edit((x) => { x.entries[cur].sets[si].done = !x.entries[cur].sets[si].done })
  const applySuggestion = () => {
    if (!suggestion) return
    edit((x) => x.entries[cur].sets.forEach((st) => { if (!st.done) st.load = suggestion.load }))
  }
  /** Passa o treino em andamento para o modo FORGE, a partir da primeira série pendente */
  const toForge = async () => {
    const cur = sRef.current!
    const saved = (await db.meta.get('forgeConfig'))?.value as ForgeConfig | undefined
    const config: ForgeConfig = { ...DEFAULT_FORGE, ...(saved ?? {}), voice: false }
    let p = { entry: 0, set: 0 }
    for (let e = 0; e < cur.entries.length; e++) { const i = cur.entries[e].sets.findIndex((x) => !x.done); if (i >= 0) { p = { entry: e, set: i }; break } }
    await db.sessions.update(cur.id, { forge: { config, exits: 0, completed: false, runtime: { phase: 'ready', entry: p.entry, set: p.set, phaseEnd: 0 } }, updatedAt: Date.now() })
    nav(`/forge/sessao/${cur.id}`, { replace: true })
  }
  const go = (i: number) => { setCur(i); setTransition(null); if (rest?.then != null) setRest(null) }
  const togglePause = () => setRest((r) => r && (r.paused != null
    ? { ...r, end: Date.now() + r.paused, paused: undefined }
    : { ...r, paused: Math.max(0, r.end - Date.now()) }))
  const finish = async () => {
    if (done === 0 && !confirm('Nenhuma série marcada. Finalizar mesmo assim?')) return
    const f = { ...sRef.current!, finishedAt: Date.now(), updatedAt: Date.now() }
    await db.sessions.put(f)
    track('workout_complete', { mode: 'guiado' })
    nav(`/sessao/${f.id}`, { replace: true })
  }

  const restLeft = rest ? Math.max(0, Math.ceil(((rest.paused ?? rest.end - now)) / 1000)) : 0
  const lastStr = last[entry.exerciseId]?.map((l) => `${l.load ?? 0}×${l.reps ?? 0}`).join(' · ')
  const elapsed = fmtDuration(now - s.startedAt)

  return (
    <div className={'forge-run guided' + (rest ? ' phase-rest' : ' phase-guided')}>
      <div className="row forge-top">
        <button className="btn ghost sm" onClick={() => nav('/')}><Icon.back /> Sair</button>
        <div className="spacer" />
        <span className="forge-chip"><Ico n="timer" />{elapsed}</span>
        <button className="btn ghost sm" onClick={toForge} title="Continuar este treino no modo FORGE"><Ico n="fire" />FORGE</button>
        <button className="btn ghost sm" onClick={() => nav(`/sessao/${s.id}`)} title="Ver como lista"><Icon.list /> Lista</button>
      </div>
      <div className="forge-progress"><div style={{ width: `${(done / totalSets) * 100}%` }} /></div>

      {/* Navegação entre exercícios */}
      <div className="ex-dots">
        {s.entries.map((e, i) => {
          const complete = e.sets.every((x) => x.done)
          return <button key={e.uid} className={'ex-dot' + (i === cur ? ' cur' : '') + (complete ? ' ok' : '')} onClick={() => go(i)} aria-label={`Exercício ${i + 1}`} />
        })}
      </div>

      <div className="card guided-card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="spacer">
            <div className="small muted" style={{ fontWeight: 700 }}>EXERCÍCIO {cur + 1} DE {s.entries.length}</div>
            <h1 style={{ fontSize: '1.5rem' }}>{ex?.name ?? 'Exercício removido'}</h1>
            <div className="small muted">
              {entry.cardio ? `Cardio · ${cardioSummary(entry.cardio)}` : `${entry.sets.length} séries · meta ${entry.targetReps} reps · descanso ${entry.rest}s${lastStr ? ` · última: ${lastStr}` : ''}`}
            </div>
          </div>
          <TierBadge tier={ex?.tier} />
        </div>
        {setIdx >= 0 && (
          <button className="btn sm swap-btn" onClick={() => setSwapping(true)}><Ico n="swap" />Máquina ocupada? Trocar</button>
        )}

        {entry.cardio ? (
          <CardioRunner c={entry.cardio} done={entry.sets[0]?.done ?? false} onFinish={finishCardio} />
        ) : (<>
        {/* Descanso ou série atual */}
        {rest ? (
          <div className="forge-center" style={{ padding: '14px 0 4px' }}>
            <div className="forge-phase">{transition ? 'EXERCÍCIO CONCLUÍDO' : 'DESCANSO'}</div>
            <div className="forge-ring" style={{ width: 'min(52vw, 210px)' }}>
              <svg viewBox="0 0 200 200">
                <circle cx="100" cy="100" r="88" className="track" />
                <circle cx="100" cy="100" r="88" className="bar" style={{ strokeDasharray: 553, strokeDashoffset: 553 * (1 - restLeft / rest.total) }} />
              </svg>
              <div className="forge-time" style={{ fontSize: 'clamp(3rem, 14vw, 4.2rem)' }}>{rest.paused != null ? '❚❚' : restLeft}</div>
            </div>
            {transition && <div className="forge-ex" style={{ fontSize: '1.05rem' }}>A seguir: {transition}</div>}
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <button className="btn" onClick={() => setRest((r) => r && { ...r, end: r.end + 15000, total: r.total + 15 })}>+15s</button>
              <button className="btn" onClick={togglePause}>{rest.paused != null ? '▶ Retomar' : '❚❚ Pausar'}</button>
              <button className="btn" onClick={() => { if (rest.then != null) go(rest.then); setRest(null) }}>{transition ? 'Ir agora' : 'Pular'}</button>
            </div>
          </div>
        ) : setIdx >= 0 ? (
          <div className="current-set">
            <div className="forge-phase" style={{ color: 'var(--accent)' }}>SÉRIE {setIdx + 1} DE {entry.sets.length}</div>
            {(entry.split ? (['D', 'E'] as Side[]) : (['D'] as Side[])).map((side) => (
              <div key={side}>
                {entry.split && <div className={'side-label ' + side}>{side === 'D' ? 'LADO DIREITO' : 'LADO ESQUERDO'}</div>}
                <div className="forge-steppers" style={{ marginTop: entry.split ? 2 : 10 }}>
                  <div>
                    <div className="small muted">Peso (kg)</div>
                    <div className="stepper">
                      <button onClick={() => step(setIdx, 'load', -2.5, side)}>−</button>
                      <NumInput decimal value={sideVal(entry.sets[setIdx], side, 'load')} placeholder="0" aria-label={`Peso da série atual${entry.split ? (side === 'D' ? ' direito' : ' esquerdo') : ''}`}
                        onValue={(v) => setVal(setIdx, 'load', v, side)} />
                      <button onClick={() => step(setIdx, 'load', 2.5, side)}>+</button>
                    </div>
                  </div>
                  <div>
                    <div className="small muted">Repetições</div>
                    <div className="stepper">
                      <button onClick={() => step(setIdx, 'reps', -1, side)}>−</button>
                      <NumInput value={sideVal(entry.sets[setIdx], side, 'reps')} placeholder="0" aria-label={`Repetições da série atual${entry.split ? (side === 'D' ? ' direito' : ' esquerdo') : ''}`}
                        onValue={(v) => setVal(setIdx, 'reps', v, side)} />
                      <button onClick={() => step(setIdx, 'reps', 1, side)}>+</button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <button className="btn ok block guided-done" onClick={executed}><Icon.check /> Executado</button>
          </div>
        ) : (
          <div className="current-set" style={{ textAlign: 'center' }}>
            <div className="forge-phase" style={{ color: 'var(--ok)' }}>✓ EXERCÍCIO CONCLUÍDO</div>
          </div>
        )}

        {/* Sugestão de carga */}
        {suggestion && setIdx >= 0 && !rest && (
          suggestion.kind === 'up' ? (
            <button className="suggest" onClick={applySuggestion}>
              <Ico n="trend" />Você fez {suggestion.reps}+ reps com {suggestion.from.toLocaleString('pt-BR')} kg da última vez. <strong>Tente {suggestion.load.toLocaleString('pt-BR')} kg</strong> · toque para aplicar
            </button>
          ) : (
            <div className="suggest hold"><Ico n="target" />Mantenha {suggestion.load.toLocaleString('pt-BR')} kg até completar {suggestion.reps}+ reps em todas as séries.</div>
          )
        )}

        {/* Acompanhamento das séries */}
        <div className="row" style={{ marginTop: 14 }}>
          <span className="small muted spacer">{entry.split ? 'Esquerdo e direito separados' : 'Séries'}</span>
          <button className={'chip side-chip' + (entry.split ? ' on' : '')} onClick={toggleSplit} title="Registrar lado esquerdo e direito separados">E | D</button>
        </div>
        <div className="set-head" style={{ marginTop: 6, marginBottom: 6 }}><span>#</span><span>kg</span><span>reps</span><span>✓</span></div>
        <div className="stack" style={{ gap: 6 }}>
          {entry.sets.map((st, si) => (
            <div key={si} className={entry.split ? 'set-pair' + (st.done ? ' done' : '') : undefined}>
              {(entry.split ? (['D', 'E'] as Side[]) : (['D'] as Side[])).map((side, k) => (
                <div key={side} className={'set-row' + (st.done ? ' done' : '') + (si === setIdx && !rest ? ' current' : '')}>
                  <span className="n">{k === 0 ? si + 1 : ''}{entry.split && <small className={'side-tag ' + side}>{side}</small>}</span>
                  <NumInput className="input" decimal value={sideVal(st, side, 'load')} placeholder="0" aria-label={`Peso série ${si + 1}${entry.split ? ' ' + side : ''}`}
                    onValue={(v) => setVal(si, 'load', v, side)} />
                  <NumInput className="input" value={sideVal(st, side, 'reps')} placeholder="0" aria-label={`Repetições série ${si + 1}${entry.split ? ' ' + side : ''}`}
                    onValue={(v) => setVal(si, 'reps', v, side)} />
                  {k === 0
                    ? <button className={'check' + (st.done ? ' on' : '')} onClick={() => (st.done || si !== setIdx ? undo(si) : executed())} aria-label={`Série ${si + 1} executada`}><Icon.check /></button>
                    : <span />}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn sm ghost" onClick={() => edit((x) => { const ss = x.entries[cur].sets; const l = ss[ss.length - 1]; ss.push({ reps: l?.reps ?? null, load: l?.load ?? null, done: false }) })}><Icon.plus /> Série</button>
          {entry.sets.length > 1 && !entry.sets[entry.sets.length - 1].done && (
            <button className="btn sm ghost" onClick={() => edit((x) => { x.entries[cur].sets.pop() })}>− Série</button>
          )}
        </div>
        </>)}
      </div>

      {/* Observações */}
      {(entry.notes || ex) && (
        <div className="card stack" style={{ gap: 10 }}>
          {entry.notes && <div className="coach-note"><Ico n="note" /><strong>Observação da ficha:</strong> {entry.notes}</div>}
          {ex && <ExerciseInfo ex={ex} />}
        </div>
      )}

      {swapping && (
        <SwapModal session={s} entryIdx={cur} onClose={() => setSwapping(false)}
          onSwapped={(next, index) => { track('exercise_swap'); save(next); setCur(index); setSwapping(false); setRest(null); setTransition(null) }} />
      )}

      <div className="row forge-actions">
        <button className="btn" disabled={cur === 0} onClick={() => go(cur - 1)}>‹ Anterior</button>
        <div className="spacer small muted" style={{ textAlign: 'center' }}>{done}/{totalSets} séries · {fmtKg(sessionVolume(s))}</div>
        {cur < s.entries.length - 1 && <button className="btn" onClick={() => go(cur + 1)}>Próximo ›</button>}
      </div>
      {(allDone || cur === s.entries.length - 1) && (
        <button className={'btn block ' + (allDone ? 'primary' : '')} style={{ minHeight: 54, marginBottom: 12 }} onClick={finish}>
          <Icon.check /> {allDone ? 'Finalizar treino' : 'Finalizar agora'}
        </button>
      )}
    </div>
  )
}
