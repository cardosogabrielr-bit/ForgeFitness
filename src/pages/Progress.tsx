import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db, epley, sessionVolume } from '../db'
import { Ico, fmtDate, fmtKg, useExerciseMap } from '../ui'

const DAY = 86400000
const startOfWeek = (ts: number) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime() }
const tooltipStyle = { background: '#222733', border: '1px solid #2c3240', borderRadius: 10, color: '#eef0f4' }

export default function Progress({ embedded = false }: { embedded?: boolean }) {
  const exMap = useExerciseMap()
  const sessions = useLiveQuery(() => db.sessions.orderBy('startedAt').filter((s) => !!s.finishedAt).toArray(), []) ?? []
  const [exId, setExId] = useState<string>('')

  const now = Date.now()
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
  const thisMonth = sessions.filter((s) => s.startedAt >= monthStart).length
  const vol30 = sessions.filter((s) => s.startedAt >= now - 30 * DAY).reduce((a, s) => a + sessionVolume(s), 0)

  // Semanas seguidas com pelo menos 1 treino
  const streak = useMemo(() => {
    const weeks = new Set(sessions.map((s) => startOfWeek(s.startedAt)))
    let w = startOfWeek(now), n = 0
    if (!weeks.has(w)) w -= 7 * DAY
    while (weeks.has(w)) { n++; w -= 7 * DAY }
    return n
  }, [sessions, now])

  // Volume semanal (últimas 8 semanas)
  const weekly = useMemo(() => {
    const cur = startOfWeek(now)
    return Array.from({ length: 8 }, (_, i) => {
      const ws = cur - (7 - i) * 7 * DAY
      const inW = sessions.filter((s) => s.startedAt >= ws && s.startedAt < ws + 7 * DAY)
      return { semana: fmtDate(ws), volume: Math.round(inW.reduce((a, s) => a + sessionVolume(s), 0)), treinos: inW.length }
    })
  }, [sessions, now])

  // Exercícios já executados + recordes
  const exStats = useMemo(() => {
    type Pt = { data: string; carga?: number; e1rm?: number; dir?: number; esq?: number }
    const m = new Map<string, { best: number; e1rm: number; count: number; split: boolean; bestD: number; bestE: number; series: Pt[] }>()
    const top = (xs: { load: number | null; reps: number | null }[]) => {
      const ok = xs.filter((x) => x.load != null && x.reps)
      return ok.length ? { best: Math.max(...ok.map((x) => x.load!)), e1: Math.max(...ok.map((x) => epley(x.load!, x.reps!))) } : null
    }
    for (const s of sessions) {
      for (const e of s.entries) {
        const done = e.sets.filter((x) => x.done)
        const d = top(done)
        const l = e.split ? top(done.map((x) => x.left).filter((x): x is { load: number | null; reps: number | null } => !!x)) : null
        if (!d && !l) continue
        const st = m.get(e.exerciseId) ?? { best: 0, e1rm: 0, count: 0, split: false, bestD: 0, bestE: 0, series: [] }
        st.best = Math.max(st.best, d?.best ?? 0, l?.best ?? 0); st.e1rm = Math.max(st.e1rm, d?.e1 ?? 0, l?.e1 ?? 0); st.count++
        if (e.split) {
          st.split = true; st.bestD = Math.max(st.bestD, d?.best ?? 0); st.bestE = Math.max(st.bestE, l?.best ?? 0)
          st.series.push({ data: fmtDate(s.startedAt), dir: d?.best, esq: l?.best })
        } else st.series.push({ data: fmtDate(s.startedAt), carga: d!.best, e1rm: Math.round(d!.e1 * 10) / 10 })
        m.set(e.exerciseId, st)
      }
    }
    return m
  }, [sessions])

  const exOptions = [...exStats.entries()].sort((a, b) => b[1].count - a[1].count)
  const selId = exId || exOptions[0]?.[0] || ''
  const sel = exStats.get(selId)


  return (
    <>
      {!embedded && (
        <div className="page-head">
          <div>
            <h1>Progresso</h1>
            <div className="sub">{sessions.length} treinos registrados</div>
          </div>
        </div>
      )}

      <div className="grid-stats">
        <div className="stat"><div className="v">{sessions.length}</div><div className="l">Treinos no total</div></div>
        <div className="stat"><div className="v">{thisMonth}</div><div className="l">Neste mês</div></div>
        <div className="stat"><div className="v">{fmtKg(vol30)}</div><div className="l">Volume 30 dias</div></div>
        <div className="stat"><div className="v">{streak} <Ico n="fire" /></div><div className="l">Semanas seguidas</div></div>
      </div>

      {!sessions.length ? (
        <div className="empty" style={{ marginTop: 20 }}>
          <h3>Sem dados ainda</h3>
          <p>Finalize seu primeiro treino para ver gráficos e recordes aqui.</p>
        </div>
      ) : (
        <>
          <div className="section-title">Volume semanal (kg)</div>
          <div className="card" style={{ height: 240, padding: '16px 8px 4px 0' }}>
            <ResponsiveContainer>
              <BarChart data={weekly}>
                <CartesianGrid stroke="#2c3240" vertical={false} />
                <XAxis dataKey="semana" stroke="#8d95a6" fontSize={11} tickLine={false} />
                <YAxis stroke="#8d95a6" fontSize={11} tickLine={false} axisLine={false} width={48} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,.04)' }} />
                <Bar dataKey="volume" fill="#ff6b2c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {exOptions.length > 0 && (
            <>
              <div className="section-title">Evolução por exercício</div>
              <div className="card stack">
                <select className="input" value={selId} onChange={(e) => setExId(e.target.value)}>
                  {exOptions.map(([id]) => <option key={id} value={id}>{exMap.get(id)?.name ?? id}</option>)}
                </select>
                {sel && (
                  <>
                    <div className="row wrap small">
                      {sel.split
                        ? <><span className="tag accent">Direito: {sel.bestD} kg</span><span className="tag" style={{ borderColor: '#4da3ff', color: '#4da3ff' }}>Esquerdo: {sel.bestE} kg</span>
                          {sel.bestD > 0 && sel.bestE > 0 && <span className="tag">Diferença: {Math.round(Math.abs(sel.bestD - sel.bestE) / Math.max(sel.bestD, sel.bestE) * 100)}%</span>}</>
                        : <span className="tag accent">Recorde: {sel.best} kg</span>}
                      <span className="tag">1RM estimado: {Math.round(sel.e1rm)} kg</span>
                      <span className="tag">{sel.count} sessões</span>
                    </div>
                    <div style={{ height: 220, marginLeft: -12 }}>
                      <ResponsiveContainer>
                        <LineChart data={sel.series}>
                          <CartesianGrid stroke="#2c3240" vertical={false} />
                          <XAxis dataKey="data" stroke="#8d95a6" fontSize={11} tickLine={false} />
                          <YAxis stroke="#8d95a6" fontSize={11} tickLine={false} axisLine={false} width={40} domain={['auto', 'auto']} />
                          <Tooltip contentStyle={tooltipStyle} />
                          <Line type="monotone" dataKey="carga" name="Maior carga" stroke="#ff6b2c" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                          <Line type="monotone" dataKey="e1rm" name="1RM estimado" stroke="#3ccf8e" strokeWidth={2} strokeDasharray="4 4" dot={false} connectNulls />
                          {sel.split && <Line type="monotone" dataKey="dir" name="Direito" stroke="#ff6b2c" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />}
                          {sel.split && <Line type="monotone" dataKey="esq" name="Esquerdo" stroke="#4da3ff" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}

    </>
  )
}
