import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db, epley, exportData, importData, sessionVolume } from '../db'
import { fmtDate, fmtKg, useExerciseMap } from '../ui'

const DAY = 86400000
const startOfWeek = (ts: number) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime() }
const tooltipStyle = { background: '#222733', border: '1px solid #2c3240', borderRadius: 10, color: '#eef0f4' }

export default function Progress() {
  const exMap = useExerciseMap()
  const sessions = useLiveQuery(() => db.sessions.orderBy('startedAt').filter((s) => !!s.finishedAt).toArray(), []) ?? []
  const [exId, setExId] = useState<string>('')
  const fileRef = useRef<HTMLInputElement>(null)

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
    const m = new Map<string, { best: number; e1rm: number; count: number; series: { data: string; carga: number; e1rm: number }[] }>()
    for (const s of sessions) {
      for (const e of s.entries) {
        const done = e.sets.filter((x) => x.done && x.load != null && x.reps)
        if (!done.length) continue
        const best = Math.max(...done.map((x) => x.load!))
        const e1 = Math.max(...done.map((x) => epley(x.load!, x.reps!)))
        const st = m.get(e.exerciseId) ?? { best: 0, e1rm: 0, count: 0, series: [] }
        st.best = Math.max(st.best, best); st.e1rm = Math.max(st.e1rm, e1); st.count++
        st.series.push({ data: fmtDate(s.startedAt), carga: best, e1rm: Math.round(e1 * 10) / 10 })
        m.set(e.exerciseId, st)
      }
    }
    return m
  }, [sessions])

  const exOptions = [...exStats.entries()].sort((a, b) => b[1].count - a[1].count)
  const selId = exId || exOptions[0]?.[0] || ''
  const sel = exStats.get(selId)

  const doExport = async () => {
    const blob = new Blob([JSON.stringify(await exportData(), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `forge-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const doImport = async (f: File) => {
    try { await importData(JSON.parse(await f.text())); alert('Backup importado!') }
    catch (err) { alert('Não foi possível importar: ' + (err as Error).message) }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Progresso</h1>
          <div className="sub">{sessions.length} treinos registrados</div>
        </div>
      </div>

      <div className="grid-stats">
        <div className="stat"><div className="v">{sessions.length}</div><div className="l">Treinos no total</div></div>
        <div className="stat"><div className="v">{thisMonth}</div><div className="l">Neste mês</div></div>
        <div className="stat"><div className="v">{fmtKg(vol30)}</div><div className="l">Volume 30 dias</div></div>
        <div className="stat"><div className="v">{streak} 🔥</div><div className="l">Semanas seguidas</div></div>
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
                      <span className="tag accent">Recorde: {sel.best} kg</span>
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
                          <Line type="monotone" dataKey="carga" name="Maior carga" stroke="#ff6b2c" strokeWidth={2.5} dot={{ r: 3 }} />
                          <Line type="monotone" dataKey="e1rm" name="1RM estimado" stroke="#3ccf8e" strokeWidth={2} strokeDasharray="4 4" dot={false} />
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

      <div className="section-title">Seus dados</div>
      <div className="card stack">
        <p className="small muted" style={{ margin: 0 }}>
          Os dados ficam salvos neste aparelho. Exporte um backup para levar para outro dispositivo (ex.: montar no PC e treinar no iPhone).
        </p>
        <div className="row wrap">
          <button className="btn" onClick={doExport}>Exportar backup</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Importar backup</button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </div>
      </div>
    </>
  )
}
