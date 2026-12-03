import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db, doneSets, sessionVolume, startSession, type Plan, type Workout } from '../db'
import { fmtDate, fmtDuration, fmtKg, Icon, useExerciseMap } from '../ui'
import { createPlan } from './Plans'

export default function Home() {
  const nav = useNavigate()
  const exMap = useExerciseMap()
  const plan = useLiveQuery(() => db.plans.filter((p) => p.active).first().then((p) => p ?? null), [])
  const sessions = useLiveQuery(() => db.sessions.orderBy('startedAt').reverse().limit(30).toArray(), []) ?? []
  const open = sessions.find((s) => !s.finishedAt)
  const finished = sessions.filter((s) => s.finishedAt)

  // Próximo treino sugerido: o seguinte ao último feito desta ficha
  let nextIdx = 0
  if (plan) {
    const last = finished.find((s) => s.planId === plan.id)
    const i = last ? plan.workouts.findIndex((w) => w.id === last.workoutId) : -1
    const n = plan.workouts.length
    nextIdx = -1
    for (let k = 1; k <= n; k++) {
      const j = ((i >= 0 ? i : -1) + k) % n
      if (plan.workouts[j].items.length) { nextIdx = j; break }
    }
  }

  const start = async (p: Plan, w: Workout) => {
    if (open && !confirm('Há um treino em andamento. Começar outro mesmo assim?')) return
    nav(`/sessao/${await startSession(p, w)}`)
  }

  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{greet} 💪</h1>
          <div className="sub">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
      </div>

      {open && (
        <div className="card click" style={{ borderColor: 'var(--accent)', marginBottom: 16 }} onClick={() => nav(`/sessao/${open.id}`)}>
          <div className="row">
            <div className="spacer">
              <div className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>EM ANDAMENTO</div>
              <h2>{open.workoutName}</h2>
              <div className="small muted">Começou às {new Date(open.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            <button className="btn primary">Continuar</button>
          </div>
        </div>
      )}

      {plan === undefined ? null : !plan ? (
        <div className="empty">
          <h3>Nenhuma ficha ativa</h3>
          <p>Monte sua ficha para começar a treinar.</p>
          <button className="btn primary" style={{ marginTop: 10 }} onClick={async () => nav(`/fichas/${await createPlan()}`)}>
            <Icon.plus /> Criar ficha
          </button>
          <button className="btn" style={{ marginTop: 10, marginLeft: 8 }} onClick={() => nav('/fichas/ia')}>✨ Montar com IA</button>
        </div>
      ) : (
        <>
          <div className="section-title">{plan.name}</div>
          <div className="grid-2">
            {plan.workouts.map((w, i) => {
              const muscles = [...new Set(w.items.map((it) => exMap.get(it.exerciseId)?.muscle).filter(Boolean))]
              return (
                <div key={w.id} className="card" style={i === nextIdx ? { borderColor: 'var(--accent)' } : undefined}>
                  <div className="row">
                    <h2 className="spacer">{w.name}</h2>
                    {i === nextIdx && <span className="tag accent">próximo</span>}
                  </div>
                  <div className="small muted" style={{ margin: '4px 0 12px' }}>
                    {w.items.length} exercícios{muscles.length ? ` · ${muscles.join(', ')}` : ''}
                  </div>
                  <button className={'btn block' + (i === nextIdx ? ' primary' : '')} disabled={!w.items.length} onClick={() => start(plan, w)}>
                    <Icon.play /> Iniciar treino
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}

      {finished.length > 0 && (
        <>
          <div className="section-title">Últimos treinos</div>
          <div className="card" style={{ padding: '4px 14px' }}>
            <div className="list">
              {finished.slice(0, 6).map((s) => (
                <div key={s.id} className="list-item pick" onClick={() => nav(`/sessao/${s.id}`)}>
                  <div className="avatar">{fmtDate(s.startedAt).split(' ')[0]}</div>
                  <div className="spacer">
                    <div style={{ fontWeight: 600 }}>{s.workoutName}</div>
                    <div className="small muted">
                      {fmtDate(s.startedAt)} · {fmtDuration(s.finishedAt! - s.startedAt)} · {doneSets(s)} séries · {fmtKg(sessionVolume(s))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  )
}
