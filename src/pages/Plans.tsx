import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db, uid, type Plan } from '../db'
import { Ico, Icon } from '../ui'

export async function createPlan(): Promise<string> {
  const now = Date.now()
  const hasActive = (await db.plans.filter((p) => p.active).count()) > 0
  const plan: Plan = {
    id: uid(), name: 'Nova ficha', active: !hasActive, createdAt: now, updatedAt: now,
    workouts: [
      { id: uid(), name: 'Treino A', items: [] },
      { id: uid(), name: 'Treino B', items: [] },
    ],
  }
  await db.plans.add(plan)
  return plan.id
}

export default function Plans() {
  const plans = useLiveQuery(() => db.plans.orderBy('updatedAt').reverse().toArray(), []) ?? []
  const nav = useNavigate()

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="tab-title">Fichas</h1>
          <div className="sub">Monte seus treinos A, B, C…</div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => nav('/fichas/ia')}><Ico n="ai" />Montar com IA</button>
          <button className="btn primary" onClick={async () => nav(`/fichas/${await createPlan()}`)}><Icon.plus /> Nova</button>
        </div>
      </div>

      {!plans.length && (
        <div className="empty">
          <h3>Nenhuma ficha ainda</h3>
          <p>Crie sua primeira ficha do zero ou deixe a IA montar uma com base no seu objetivo.</p>
        </div>
      )}

      <div className="grid-2">
        {plans.map((p) => {
          const total = p.workouts.reduce((a, w) => a + w.items.length, 0)
          return (
            <div key={p.id} className="card click" onClick={() => nav(`/fichas/${p.id}`)}>
              <div className="row">
                <h2 className="spacer">{p.name}</h2>
                {p.active && <span className="tag accent">ativa</span>}
              </div>
              <div className="small muted" style={{ marginTop: 6 }}>
                {p.workouts.length} treinos · {total} exercícios
              </div>
              <div className="row wrap" style={{ marginTop: 10 }}>
                {p.workouts.map((w) => <span key={w.id} className="tag">{w.name}</span>)}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
