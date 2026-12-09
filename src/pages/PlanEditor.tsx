import { defaultCardio } from '../cardio'
import { CardioEditor } from '../components/cardio'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, uid, type Plan, type Workout, type WorkoutItem } from '../db'
import { ExercisePicker, Icon, TierBadge, useExerciseMap } from '../ui'

const LETTERS = 'ABCDEFGHIJ'

export default function PlanEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const [plan, setPlan] = useState<Plan | null>(null)
  const [wIdx, setWIdx] = useState(0)
  const [picking, setPicking] = useState(false)
  const loaded = useRef(false)

  useEffect(() => {
    db.plans.get(id!).then((p) => { if (p) { setPlan(p); loaded.current = true } else nav('/fichas') })
  }, [id, nav])

  // Autosave
  useEffect(() => {
    if (!plan || !loaded.current) return
    const t = setTimeout(() => db.plans.put({ ...plan, updatedAt: Date.now() }), 300)
    return () => clearTimeout(t)
  }, [plan])

  if (!plan) return null
  const workout = plan.workouts[wIdx]

  const update = (fn: (p: Plan) => Plan) => setPlan((p) => (p ? fn(structuredClone(p)) : p))
  const updateWorkout = (fn: (w: Workout) => void) => update((p) => { fn(p.workouts[wIdx]); return p })
  const updateItem = (i: number, patch: Partial<WorkoutItem>) => updateWorkout((w) => { w.items[i] = { ...w.items[i], ...patch } })

  const addWorkout = () => {
    update((p) => { p.workouts.push({ id: uid(), name: `Treino ${LETTERS[p.workouts.length] ?? p.workouts.length + 1}`, items: [] }); return p })
    setWIdx(plan.workouts.length)
  }
  const duplicateWorkout = () => {
    update((p) => {
      const w = p.workouts[wIdx]
      p.workouts.splice(wIdx + 1, 0, { id: uid(), name: `${w.name} (cópia)`, items: w.items.map((it) => ({ ...it, uid: uid() })) })
      return p
    })
    setWIdx(wIdx + 1)
  }
  const removeWorkout = () => {
    if (plan.workouts.length <= 1 || !confirm(`Remover "${workout.name}"?`)) return
    update((p) => { p.workouts.splice(wIdx, 1); return p })
    setWIdx(Math.max(0, wIdx - 1))
  }
  const move = (i: number, d: -1 | 1) => updateWorkout((w) => {
    const j = i + d
    if (j < 0 || j >= w.items.length) return
    ;[w.items[i], w.items[j]] = [w.items[j], w.items[i]]
  })
  const setActive = async (v: boolean) => {
    if (v) await db.plans.toCollection().modify((p) => { p.active = false })
    update((p) => { p.active = v; return p })
  }
  const deletePlan = async () => {
    if (!confirm(`Excluir a ficha "${plan.name}"? O histórico de treinos é mantido.`)) return
    loaded.current = false
    await db.plans.delete(plan.id)
    nav('/fichas')
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn ghost sm" onClick={() => nav('/fichas')}><Icon.back /> Fichas</button>
        <div className="spacer" />
        <button className="btn ghost sm danger" onClick={deletePlan}><Icon.trash /> Excluir ficha</button>
      </div>

      <input
        className="input" style={{ fontSize: '1.4rem', fontWeight: 750, background: 'transparent', border: 0, padding: 0 }}
        value={plan.name} onChange={(e) => update((p) => { p.name = e.target.value; return p })}
        aria-label="Nome da ficha"
      />
      <label className="row small muted" style={{ margin: '8px 0 18px', cursor: 'pointer' }}>
        <input type="checkbox" checked={plan.active} onChange={(e) => setActive(e.target.checked)} />
        Ficha ativa (aparece na tela Treinar)
      </label>

      <div className="editor">
        <div className="side stack">
          <div className="tabs">
            {plan.workouts.map((w, i) => (
              <button key={w.id} className={'chip' + (i === wIdx ? ' on' : '')} onClick={() => setWIdx(i)}>
                {w.name} <span className="muted">· {w.items.length}</span>
              </button>
            ))}
            <button className="chip" onClick={addWorkout}>+ Treino</button>
          </div>
          <textarea
            className="input small" placeholder="Observações da ficha (objetivo, frequência, periodização…)"
            value={plan.notes ?? ''} onChange={(e) => update((p) => { p.notes = e.target.value; return p })}
          />
        </div>

        <div className="card stack">
          <div className="row">
            <input className="input spacer" style={{ fontWeight: 700 }} value={workout.name}
              onChange={(e) => updateWorkout((w) => { w.name = e.target.value })} aria-label="Nome do treino" />
            <button className="btn icon" title="Duplicar treino" onClick={duplicateWorkout}><Icon.copy /></button>
            <button className="btn icon danger" title="Remover treino" onClick={removeWorkout} disabled={plan.workouts.length <= 1}><Icon.trash /></button>
          </div>

          {!workout.items.length && (
            <div className="empty"><h3>Treino vazio</h3><p>Adicione os exercícios desse treino.</p></div>
          )}

          {workout.items.map((it, i) => {
            const ex = exMap.get(it.exerciseId)
            return (
              <div key={it.uid} className="item-row">
                <div className="row">
                  <span className="tag accent">{i + 1}</span>
                  <div className="spacer" style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 650 }}>{ex?.name ?? 'Exercício removido'}</div>
                    <div className="small muted">{ex?.focus ?? ex?.muscle}</div>
                  </div>
                  <TierBadge tier={ex?.tier} />
                  <button className="btn icon sm ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir"><Icon.up /></button>
                  <button className="btn icon sm ghost" onClick={() => move(i, 1)} disabled={i === workout.items.length - 1} aria-label="Descer"><Icon.down /></button>
                  <button className="btn icon sm ghost danger" onClick={() => updateWorkout((w) => { w.items.splice(i, 1) })} aria-label="Remover"><Icon.trash /></button>
                </div>
                {ex?.muscle === 'Cardio' ? (
                  <CardioEditor c={it.cardio ?? defaultCardio()} onChange={(c) => updateItem(i, { cardio: c, sets: 1, reps: `${c.totalMin} min`, rest: 0 })} />
                ) : (
                <div className="item-grid">
                  <label className="field">Séries
                    <input className="input" type="number" inputMode="numeric" min={1} max={20} value={it.sets}
                      onChange={(e) => updateItem(i, { sets: Math.max(1, Math.min(20, +e.target.value || 1)) })} />
                  </label>
                  <label className="field">Reps
                    <input className="input" value={it.reps} onChange={(e) => updateItem(i, { reps: e.target.value })} placeholder="8-12" />
                  </label>
                  <label className="field">Carga (kg)
                    <input className="input" type="number" inputMode="decimal" step="0.5" value={it.load ?? ''}
                      onChange={(e) => updateItem(i, { load: e.target.value === '' ? undefined : +e.target.value })} placeholder="—" />
                  </label>
                  <label className="field">Pausa (s)
                    <input className="input" type="number" inputMode="numeric" step={15} value={it.rest}
                      onChange={(e) => updateItem(i, { rest: Math.max(0, +e.target.value || 0) })} />
                  </label>
                </div>
                )}
                <input className="input small" style={{ marginTop: 8, minHeight: 36 }} placeholder="Observação do personal / IA (técnica, cadência, drop-set…)"
                  value={it.notes ?? ''} onChange={(e) => updateItem(i, { notes: e.target.value || undefined })} />
              </div>
            )
          })}

          <button className="btn block" onClick={() => setPicking(true)}><Icon.plus /> Adicionar exercícios</button>
        </div>
      </div>

      {picking && (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(ids) => {
            updateWorkout((w) => { ids.forEach((exerciseId) => w.items.push(exMap.get(exerciseId)?.muscle === 'Cardio'
              ? { uid: uid(), exerciseId, sets: 1, reps: '30 min', rest: 0, cardio: defaultCardio() }
              : { uid: uid(), exerciseId, sets: 3, reps: '10', rest: 90 })) })
            setPicking(false)
          }}
        />
      )}
    </>
  )
}
