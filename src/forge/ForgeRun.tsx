import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, type ForgePhase, type Session, type SetLog } from '../db'
import { forgeXp, XP } from '../gamification'
import { Ico, Icon, Modal, useExerciseMap } from '../ui'
import { keepAwake, say, sfx, unlockAudio, vibrate } from './sound'
import { track } from '../cloud/analytics'

const EXIT_GRACE_MS = 2000 // saídas mais curtas que isso (ex.: puxar a central de notificações) não contam
const PHASE_LABEL: Record<ForgePhase, string> = {
  ready: 'PRONTO', countdown: 'PREPARE', work: 'FORJA!', grace: 'REGISTRE', rest: 'DESCANSO', done: 'FORJADO',
}

type Pos = { entry: number; set: number }
const nextPos = (s: Session, p: Pos): Pos | null => {
  if (p.set + 1 < s.entries[p.entry].sets.length) return { entry: p.entry, set: p.set + 1 }
  for (let e = p.entry + 1; e < s.entries.length; e++) if (s.entries[e].sets.length) return { entry: e, set: 0 }
  return null
}
const firstPos = (s: Session): Pos | null => {
  const e = s.entries.findIndex((x) => x.sets.length)
  return e < 0 ? null : { entry: e, set: 0 }
}
/** Primeira série ainda não feita (para continuar um treino pela metade) */
export const firstPending = (s: Session): Pos | null => {
  for (let e = 0; e < s.entries.length; e++) {
    const i = s.entries[e].sets.findIndex((x) => !x.done)
    if (i >= 0) return { entry: e, set: i }
  }
  return firstPos(s)
}

export default function ForgeRun() {
  const { id } = useParams()
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const [s, setS] = useState<Session | null>(null)
  const [now, setNow] = useState(Date.now())
  const [toast, setToast] = useState<string | null>(null)
  const [pop, setPop] = useState<string | null>(null)
  type Draft = { load: string; reps: string; loadL: string; repsL: string }
  const [draft, setDraft] = useState<Draft>({ load: '', reps: '', loadL: '', repsL: '' })
  const [broken, setBroken] = useState<string | null>(null) // série atual perdeu o dobro (saiu do app)
  const [picking, setPicking] = useState(false)
  const sRef = useRef<Session | null>(null)
  const lastTick = useRef<number>(-1)
  const hiddenAt = useRef<number | null>(null)

  const save = useCallback((next: Session) => {
    sRef.current = next; setS(next)
    db.sessions.put({ ...next, updatedAt: Date.now() })
  }, [])

  useEffect(() => {
    db.sessions.get(id!).then((x) => {
      if (!x?.forge) return nav('/', { replace: true })
      if (x.finishedAt && x.forge.runtime?.phase !== 'done') return nav(`/sessao/${x.id}`, { replace: true })
      sRef.current = x; setS(x)
    })
  }, [id, nav])

  const cfg = s?.forge?.config
  const rt = s?.forge?.runtime
  // Lêem sempre o estado atual (refs), para não ficarem presas a um render antigo dentro dos callbacks
  const exMapRef = useRef(exMap); exMapRef.current = exMap
  const restOf = (entry: number) => {
    const cur = sRef.current!; const r = cur.forge!.config.rest
    return r === 'plan' ? cur.entries[entry].rest : r
  }
  const exName = (entry: number) => exMapRef.current.get(sRef.current?.entries[entry]?.exerciseId ?? '')?.name ?? 'Exercício'
  const totalSets = s?.entries.reduce((a, e) => a + e.sets.length, 0) ?? 0
  const doneCount = s?.entries.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0) ?? 0

  /* ---------- Transições ---------- */
  const go = useCallback((phase: ForgePhase, pos: Pos, seconds: number, extra?: (x: Session) => void) => {
    const cur = sRef.current!
    const next: Session = structuredClone(cur)
    extra?.(next)
    next.forge!.runtime = { phase, entry: pos.entry, set: pos.set, phaseEnd: Date.now() + seconds * 1000 }
    lastTick.current = -1
    save(next)
  }, [save])

  const startSet = useCallback((pos: Pos) => {
    const cur = sRef.current!; const c = cur.forge!.config
    const e = cur.entries[pos.entry]
    setBroken(null)
    const isLast = pos.set === e.sets.length - 1
    say(`${exName(pos.entry)}. Série ${pos.set + 1} de ${e.sets.length}${isLast ? ', a última' : ''}.`)
    if (c.countdown) go('countdown', pos, 3)
    else { sfx.go(); vibrate(200); go('work', pos, c.work) }
  }, [go]) // eslint-disable-line react-hooks/exhaustive-deps

  const toGrace = useCallback((pos: Pos) => {
    const cur = sRef.current!
    const set = cur.entries[pos.entry].sets[pos.set]
    const str = (v: number | null | undefined) => (v != null ? String(v) : '')
    setDraft({ load: str(set.load), reps: str(set.reps), loadL: str(set.left?.load ?? set.load), repsL: str(set.left?.reps ?? set.reps) })
    sfx.stop(); vibrate([150, 80, 150]); say('Registre.')
    go('grace', pos, cur.forge!.config.grace)
  }, [go])

  const finish = useCallback(() => {
    const cur = structuredClone(sRef.current!)
    cur.forge!.completed = true
    cur.forge!.runtime = { phase: 'done', entry: 0, set: 0, phaseEnd: 0 }
    cur.finishedAt = Date.now()
    save(cur)
    sfx.victory(); vibrate([200, 100, 200, 100, 400]); say('Treino forjado!')
    track('workout_complete', { mode: 'forge', forge_exits: cur.forge!.exits })
    keepAwake(false)
  }, [save])

  const afterSet = useCallback((pos: Pos, result: 'ok' | 'fail', load: number | null, reps: number | null, left?: { load: number | null; reps: number | null }) => {
    const n = nextPos(sRef.current!, pos)
    const apply = (x: Session) => {
      const e = x.entries[pos.entry]
      const set = e.sets[pos.set]
      set.done = true; set.load = load; set.reps = reps; set.forge = result
      if (e.split && left) set.left = left
      // carrega o peso para a próxima série do mesmo exercício, se ela estiver vazia
      const nx = e.sets[pos.set + 1]
      if (nx && nx.load == null) nx.load = load
      if (nx && e.split && left && nx.left?.load == null) nx.left = { reps: nx.left?.reps ?? left.reps, load: left.load }
    }
    if (result === 'ok') { sfx.ok(); setPop(`+${XP.forgeSet} XP`) } else { sfx.fail(); setPop(`+${XP.set} XP`) }
    setTimeout(() => setPop(null), 1400)
    if (!n) {
      const cur = structuredClone(sRef.current!); apply(cur); sRef.current = cur
      finish(); return
    }
    const rest = restOf(pos.entry)
    const sameEx = n.entry === pos.entry
    say(result === 'fail' ? 'Tempo esgotado. Descanse.' : sameEx ? 'Boa. Descanse.' : `Boa. Próximo: ${exName(n.entry)}.`)
    go('rest', n, rest, apply)
  }, [finish, go]) // eslint-disable-line react-hooks/exhaustive-deps

  const num = (v: string, fallback: number | null = null) => (v === '' ? fallback : Number(v.replace(',', '.')))
  const draftLeft = (set?: SetLog) => ({ load: num(draft.loadL, set?.left?.load ?? null), reps: num(draft.repsL, set?.left?.reps ?? null) })
  const confirm = () => {
    if (!rt) return
    const set = s?.entries[rt.entry].sets[rt.set]
    afterSet({ entry: rt.entry, set: rt.set }, broken ? 'fail' : 'ok', num(draft.load), num(draft.reps), draftLeft(set))
  }

  /* ---------- Relógio ---------- */
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!s || !rt || !cfg || rt.pausedLeft != null) return
    if (['ready', 'done'].includes(rt.phase)) return
    const left = Math.ceil((rt.phaseEnd - now) / 1000)
    const pos = { entry: rt.entry, set: rt.set }
    if (left !== lastTick.current) {
      lastTick.current = left
      if (left <= 3 && left >= 1 && rt.phase !== 'grace') sfx.tick()
      if (rt.phase === 'grace' && left === 5) say('Cinco segundos.')
    }
    if (now < rt.phaseEnd) return
    if (rt.phase === 'countdown') { sfx.go(); vibrate(200); say('Vai!'); go('work', pos, cfg.work) }
    else if (rt.phase === 'work') toGrace(pos)
    else if (rt.phase === 'grace') {
      const set = s.entries[pos.entry].sets[pos.set]
      afterSet(pos, 'fail', num(draft.load, set.load), num(draft.reps, set.reps), draftLeft(set))
    } else if (rt.phase === 'rest') startSet(pos)
  }, [now]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Foco: tela ligada e saída do app ---------- */
  useEffect(() => {
    keepAwake(true)
    const onVis = () => {
      if (document.visibilityState === 'hidden') { hiddenAt.current = Date.now(); return }
      keepAwake(true)
      const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0
      hiddenAt.current = null
      const cur = sRef.current
      const phase = cur?.forge?.runtime?.phase
      if (!cur || away < EXIT_GRACE_MS || !phase || ['ready', 'done'].includes(phase)) return
      const next = structuredClone(cur)
      next.forge!.exits += 1
      save(next)
      if (phase === 'work' || phase === 'grace' || phase === 'countdown') setBroken('saída')
      sfx.fail(); vibrate([300, 100, 300])
      setToast(`Você saiu do app por ${Math.round(away / 1000)}s: −10% do bônus${phase === 'rest' ? '' : ' e esta série perdeu o dobro'}.`)
      setTimeout(() => setToast(null), 5000)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); keepAwake(false) }
  }, [save])

  if (!s || !rt || !cfg) return null

  const pos = { entry: rt.entry, set: rt.set }
  const entry = s.entries[pos.entry]
  const left = rt.pausedLeft != null ? Math.ceil(rt.pausedLeft / 1000) : Math.max(0, Math.ceil((rt.phaseEnd - now) / 1000))
  const total = rt.phase === 'work' ? cfg.work : rt.phase === 'grace' ? cfg.grace : rt.phase === 'rest' ? restOf(pos.entry) : 3
  const frac = ['ready', 'done'].includes(rt.phase) ? 1 : Math.max(0, Math.min(1, left / total))
  const fx = forgeXp(s)
  const potentialBonus = Math.round(fx.ok * XP.forgeSet * XP.forgeBonusRate * Math.max(0, 1 - XP.exitPenalty * s.forge!.exits))

  const pause = () => {
    const cur = structuredClone(s)
    const r = cur.forge!.runtime!
    if (r.pausedLeft != null) { r.phaseEnd = Date.now() + r.pausedLeft; delete r.pausedLeft }
    else r.pausedLeft = Math.max(0, r.phaseEnd - Date.now())
    save(cur)
  }
  const abort = async () => {
    if (!window.confirm('Encerrar o modo FORGE? Você mantém o XP das séries feitas, mas perde o bônus de 40%.')) return
    const cur = structuredClone(s)
    cur.forge!.aborted = true
    cur.forge!.runtime = { phase: 'done', entry: 0, set: 0, phaseEnd: 0 }
    cur.finishedAt = Date.now()
    save(cur); keepAwake(false)
    nav(`/sessao/${cur.id}`, { replace: true })
  }
  const begin = () => {
    unlockAudio({ sound: cfg.sound, voice: cfg.voice })
    startSet(pos)
  }
  /** Vai para um exercício (inclusive um já feito, para refazer) e espera o toque em Começar */
  const jump = (entry: number) => {
    const i = s.entries[entry].sets.findIndex((x) => !x.done)
    setPicking(false); setBroken(null)
    go('ready', { entry, set: i >= 0 ? i : 0 }, 0)
  }
  const restart = () => {
    const p = firstPending(s); setPicking(false); setBroken(null)
    if (p) go('ready', p, 0)
  }
  const step = (k: keyof Draft, d: number) => setDraft((x) => {
    const v = Math.max(0, (Number((x[k] || '0').replace(',', '.')) || 0) + d)
    return { ...x, [k]: String(Math.round(v * 10) / 10) }
  })

  /* ---------- Resumo final ---------- */
  if (rt.phase === 'done') {
    return (
      <div className="forge-run phase-done">
        <div className="forge-flame big">🔥</div>
        <h1 style={{ textAlign: 'center' }}>Treino forjado!</h1>
        <div className="forge-summary card">
          <div className="row"><span className="spacer">Séries perfeitas ({fx.ok} × {XP.forgeSet})</span><strong>{(fx.ok * XP.forgeSet).toLocaleString('pt-BR')}</strong></div>
          {doneCount - fx.ok > 0 && <div className="row"><span className="spacer">Séries fora do tempo ({doneCount - fx.ok} × {XP.set})</span><strong>{((doneCount - fx.ok) * XP.set).toLocaleString('pt-BR')}</strong></div>}
          <div className="row"><span className="spacer">Bônus FORGE (40%){s.forge!.exits ? ` · −${s.forge!.exits * 10}% por saídas` : ''}</span><strong style={{ color: 'var(--accent)' }}>+{fx.bonus.toLocaleString('pt-BR')}</strong></div>
          <div className="row small muted"><span className="spacer">+ conclusão, volume e recordes no resumo</span></div>
          <div className="row total"><span className="spacer">XP das séries + bônus</span><strong>{(fx.setXp + fx.bonus).toLocaleString('pt-BR')}</strong></div>
        </div>
        {s.forge!.exits === 0 && <p style={{ textAlign: 'center', margin: 0 }}><Ico n="calm" />Foco de aço: você não saiu do app nenhuma vez.</p>}
        <button className="btn primary block forge-ignite" onClick={() => nav(`/sessao/${s.id}`, { replace: true })}>Ver resumo completo</button>
      </div>
    )
  }

  return (
    <div className={`forge-run phase-${rt.phase}`}>
      <div className="row forge-top">
        <button className="btn ghost sm" onClick={abort}><Icon.x /> Encerrar</button>
        <div className="spacer" />
        <button className="btn ghost sm" onClick={() => setPicking(true)}><Icon.list /> Exercícios</button>
        <span className="forge-chip"><Ico n="bolt" />{fx.setXp.toLocaleString('pt-BR')} XP</span>
        <span className="forge-chip" title="Saídas do app">Saídas: {s.forge!.exits}</span>
      </div>

      <div className="forge-progress"><div style={{ width: `${(doneCount / totalSets) * 100}%` }} /></div>
      <div className="small muted" style={{ textAlign: 'center' }}>{doneCount}/{totalSets} séries · bônus em jogo: +{potentialBonus.toLocaleString('pt-BR')} XP</div>

      {rt.phase === 'ready' ? (
        <div className="forge-center">
          <div className="forge-ex">{exName(pos.entry)}</div>
          <div className="muted" style={{ textAlign: 'center' }}>Série {pos.set + 1} de {entry.sets.length}{entry.sets[pos.set]?.done ? ' · refazendo' : ''}</div>
          <p className="muted" style={{ textAlign: 'center' }}>Coloque o celular onde dê para ver a tela. Ao tocar, a contagem começa.</p>
          <button className="btn primary forge-ignite" onClick={begin}>Começar</button>
        </div>
      ) : (
        <>
          <div className="forge-center">
            <div className="forge-phase">{PHASE_LABEL[rt.phase]}</div>
            <div className="forge-ring">
              <svg viewBox="0 0 200 200">
                <circle cx="100" cy="100" r="88" className="track" />
                <circle cx="100" cy="100" r="88" className="bar" style={{ strokeDasharray: 553, strokeDashoffset: 553 * (1 - frac) }} />
              </svg>
              <div className="forge-time">{rt.pausedLeft != null ? '❚❚' : left}</div>
            </div>
            <div className="forge-ex">{rt.phase === 'rest' ? `A seguir: ${exName(pos.entry)}` : exName(pos.entry)}</div>
            <div className="muted">
              Série {pos.set + 1} de {entry.sets.length} · meta {entry.targetReps} reps
              {entry.sets[pos.set].load != null && ` · ${entry.split ? 'D ' : ''}${entry.sets[pos.set].load} kg`}{entry.split && entry.sets[pos.set].left?.load != null && ` · E ${entry.sets[pos.set].left!.load} kg`}
            </div>
            {broken && rt.phase !== 'rest' && <div className="tag" style={{ marginTop: 8, color: 'var(--danger)' }}>Esta série perdeu o dobro de XP</div>}
          </div>

          {rt.phase === 'grace' && (
            <div className="forge-log card">
              {(entry.split ? (['D', 'E'] as const) : (['D'] as const)).map((side) => {
                const kl = side === 'D' ? 'load' : 'loadL', kr = side === 'D' ? 'reps' : 'repsL'
                return (
                  <div key={side}>
                    {entry.split && <div className={'side-label ' + side}>{side === 'D' ? 'LADO DIREITO' : 'LADO ESQUERDO'}</div>}
                    <div className="forge-steppers">
                      <div>
                        <div className="small muted">Peso (kg)</div>
                        <div className="stepper">
                          <button onClick={() => step(kl, -2.5)}>−</button>
                          <input inputMode="decimal" value={draft[kl]} onFocus={(e) => e.currentTarget.select()} onMouseUp={(e) => e.preventDefault()} onChange={(e) => setDraft({ ...draft, [kl]: e.target.value })} aria-label={`Peso executado${entry.split ? ' ' + side : ''}`} />
                          <button onClick={() => step(kl, 2.5)}>+</button>
                        </div>
                      </div>
                      <div>
                        <div className="small muted">Repetições</div>
                        <div className="stepper">
                          <button onClick={() => step(kr, -1)}>−</button>
                          <input inputMode="numeric" value={draft[kr]} onFocus={(e) => e.currentTarget.select()} onMouseUp={(e) => e.preventDefault()} onChange={(e) => setDraft({ ...draft, [kr]: e.target.value })} aria-label={`Repetições feitas${entry.split ? ' ' + side : ''}`} />
                          <button onClick={() => step(kr, 1)}>+</button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
              <button className="btn primary block forge-confirm" onClick={confirm}>
                <Icon.check /> Confirmar · +{broken ? XP.set : XP.forgeSet} XP
              </button>
            </div>
          )}

          <div className="row forge-actions">
            {rt.phase === 'work' && <button className="btn block" onClick={() => toGrace(pos)}>Terminei a série</button>}
            {rt.phase === 'rest' && (
              <>
                <button className="btn" onClick={() => { const c = structuredClone(s); c.forge!.runtime!.phaseEnd += 15000; save(c) }}>+15s</button>
                <button className="btn spacer" onClick={() => startSet(pos)}>Pular descanso</button>
              </>
            )}
            {rt.phase !== 'grace' && <button className="btn" onClick={pause}>{rt.pausedLeft != null ? '▶ Retomar' : '❚❚ Pausar'}</button>}
          </div>
        </>
      )}

      {picking && (
        <Modal title="Exercícios do treino" onClose={() => setPicking(false)}>
          <p className="small muted" style={{ marginTop: 0 }}>Toque para ir a um exercício, inclusive um já feito para refazer. A contagem só começa quando você tocar em Começar.</p>
          <div className="list">
            {s.entries.map((e, i) => {
              const d = e.sets.filter((x) => x.done).length
              return (
                <button key={i} className="list-item click" style={{ textAlign: 'left', ...(i === pos.entry ? { borderColor: 'var(--accent)' } : {}) }} onClick={() => jump(i)} disabled={!e.sets.length}>
                  <span className="tag accent">{i + 1}</span>
                  <div className="spacer" style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700 }}>{exName(i)}</div>
                    <div className="small muted">{d}/{e.sets.length} séries{d === e.sets.length && d > 0 ? ' · ✓ feito' : ''}{i === pos.entry ? ' · atual' : ''}</div>
                  </div>
                </button>
              )
            })}
          </div>
          <button className="btn block" style={{ marginTop: 12 }} onClick={restart}>↺ Reiniciar no primeiro exercício pendente</button>
        </Modal>
      )}

      {pop && <div className="forge-pop">{pop}</div>}
      {toast && <div className="forge-toast">{toast}</div>}
    </div>
  )
}
