import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, lastSetsFor, uid, type Session, type SetLog } from '../db'
import { useProfile } from '../hooks'
import { swapOptions } from '../swap'
import { Modal, TierBadge } from '../ui'
import { machineOfExercise } from './machines'

/**
 * Troca o exercício de uma entrada da sessão. Se já houver séries feitas, elas ficam no
 * exercício original e as restantes vão para o novo (nova entrada logo depois).
 * Retorna o índice da entrada que passou a ter o exercício novo.
 */
export async function applySwap(s: Session, entryIdx: number, newId: string, alsoPlan: boolean): Promise<{ session: Session; index: number }> {
  const next = structuredClone(s)
  const e = next.entries[entryIdx]
  const last = await lastSetsFor(newId)
  const fresh = (n: number): SetLog[] => Array.from({ length: n }, (_, i) => ({
    load: last?.[i]?.load ?? last?.[last.length - 1]?.load ?? null,
    reps: last?.[i]?.reps ?? last?.[last.length - 1]?.reps ?? null,
    done: false,
  }))
  const done = e.sets.filter((x) => x.done)
  let index = entryIdx
  if (!done.length) {
    e.exerciseId = newId; e.sets = fresh(e.sets.length)
  } else {
    const remaining = e.sets.length - done.length
    e.sets = done
    if (remaining > 0) {
      next.entries.splice(entryIdx + 1, 0, { ...e, uid: uid(), exerciseId: newId, sets: fresh(remaining) })
      index = entryIdx + 1
    }
  }
  if (alsoPlan) {
    const plan = await db.plans.get(s.planId)
    const w = plan?.workouts.find((x) => x.id === s.workoutId)
    const old = s.entries[entryIdx].exerciseId
    const item = w?.items.find((it) => it.exerciseId === old)
    if (plan && item) { item.exerciseId = newId; await db.plans.put({ ...plan, updatedAt: Date.now() }) }
  }
  return { session: next, index }
}

export function SwapModal({ session, entryIdx, onClose, onSwapped }: {
  session: Session; entryIdx: number; onClose: () => void; onSwapped: (s: Session, index: number) => void
}) {
  const profile = useProfile()
  const all = useLiveQuery(() => db.exercises.toArray(), []) ?? []
  const doneBefore = useLiveQuery(async () => {
    const ss = await db.sessions.filter((x) => !!x.finishedAt).toArray()
    return new Set(ss.flatMap((x) => x.entries.filter((e) => e.sets.some((y) => y.done)).map((e) => e.exerciseId)))
  }, []) ?? new Set<string>()
  const [showAll, setShowAll] = useState(false)
  const [alsoPlan, setAlsoPlan] = useState(false)
  const [last, setLast] = useState<Record<string, string>>({})
  const entry = session.entries[entryIdx]
  const current = all.find((e) => e.id === entry.exerciseId)
  const hasPlan = !!session.planId && session.planId !== 'x'

  const options = useMemo(() => (current
    ? swapOptions(current, all, profile, { doneBefore, inSession: new Set(session.entries.map((e) => e.exerciseId)) })
    : []), [current, all, profile, doneBefore, session])
  const available = options.filter((o) => o.available)
  const shown = (showAll ? options : available).slice(0, showAll ? 12 : 6)

  useEffect(() => {
    shown.forEach((o) => {
      if (o.ex.id in last) return
      lastSetsFor(o.ex.id).then((l) => setLast((p) => ({ ...p, [o.ex.id]: l?.length ? l.map((x) => `${x.load ?? 0}×${x.reps ?? 0}`).join(' · ') : '' })))
    })
  }, [shown, last])

  if (!current) return null
  const busy = machineOfExercise(current)
  const pick = async (id: string) => {
    const r = await applySwap(session, entryIdx, id, alsoPlan)
    onSwapped(r.session, r.index)
  }
  const doneCount = entry.sets.filter((x) => x.done).length

  return (
    <Modal title="Máquina ocupada? Trocar" onClose={onClose}
      footer={hasPlan ? (
        <label className="row small" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={alsoPlan} onChange={(e) => setAlsoPlan(e.target.checked)} />
          Trocar também na ficha (próximos treinos)
        </label>
      ) : undefined}>
      <div className="stack">
        <div className="small muted">
          Trocando <strong style={{ color: 'var(--text)' }}>{current.name}</strong>
          {busy && busy.name !== current.name ? ` (${busy.name})` : ''} · {current.muscle}
          {doneCount > 0 && (doneCount === 1 ? ' · a série feita fica registrada nele' : ` · as ${doneCount} séries feitas ficam registradas nele`)}
        </div>
        {!shown.length && (
          <div className="empty" style={{ padding: 20 }}>
            <h3>Nenhuma alternativa disponível</h3>
            <p>Não achei outro exercício de {current.muscle.toLowerCase()} com o que existe na sua academia.</p>
          </div>
        )}
        {shown.map((o) => (
          <button key={o.ex.id} className={'swap-opt' + (o.available ? '' : ' unavailable')} onClick={() => pick(o.ex.id)}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div className="spacer" style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 650 }}>{o.ex.name}</div>
                <div className="small muted">{o.ex.equipmentDetail ?? o.ex.equipment}{last[o.ex.id] ? ` · última: ${last[o.ex.id]}` : ''}</div>
              </div>
              <TierBadge tier={o.ex.tier} />
            </div>
            <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
              {o.reasons.map((r) => <span key={r} className={'tag' + (r === 'mesmo movimento' ? ' accent' : '')}>{r}</span>)}
              {!o.available && <span className="tag" style={{ color: 'var(--danger)' }}>não marcado na sua academia</span>}
            </div>
          </button>
        ))}
        {options.length > available.length && (
          <button className="btn ghost sm" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Mostrar só o que tem na minha academia' : `Mostrar também o que não está na minha academia (${options.length - available.length})`}
          </button>
        )}
      </div>
    </Modal>
  )
}
