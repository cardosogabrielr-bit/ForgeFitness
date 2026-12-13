import { useEffect, useMemo, useRef, useState } from 'react'
import { cardioSummary, clockSec, fmtSec, PHASE_COLOR, PHASE_NAME, phases, rounds, type CardioPlan } from '../cardio'
import { Choice } from './fields'
import { say, sfx, unlockAudio, vibrate } from '../forge/sound'

/** Barra com a sequência de fases (proporcional ao tempo) */
function Timeline({ c, at }: { c: CardioPlan; at?: number }) {
  const ps = phases(c)
  const total = ps.reduce((a, p) => a + p.sec, 0)
  return (
    <div className="cardio-timeline" aria-hidden>
      {ps.map((p, i) => (
        <div key={i} style={{ flexGrow: p.sec, background: PHASE_COLOR[p.kind], opacity: at == null || i === at ? 1 : i < at ? 0.35 : 0.6 }} title={`${p.label} · ${fmtSec(p.sec)}`} />
      ))}
      <span className="sr-only">{Math.round(total / 60)} min</span>
    </div>
  )
}

/** Card de cardio: tempo × intensidade */
export function CardioCard({ c }: { c: CardioPlan }) {
  const n = rounds(c)
  return (
    <div className="cardio-card">
      <div className="row">
        <div className="cardio-total">⏱ {c.totalMin} min</div>
        <span className="tag">{c.mode === 'intervalado' ? 'Intervalado (HIIT)' : 'Contínuo'}</span>
      </div>
      <Timeline c={c} />
      <div className="cardio-rows">
        {!!c.warmupMin && <Row color={PHASE_COLOR.aquecimento} name="Aquecimento" time={`${c.warmupMin} min`} what={c.recIntensity ?? 'leve'} />}
        {c.mode === 'intervalado' ? (
          <>
            <Row color={PHASE_COLOR.estimulo} name="Estímulo" time={fmtSec(c.workSec ?? 60)} what={c.workIntensity ?? 'forte'} />
            <Row color={PHASE_COLOR.recuperacao} name="Recuperação" time={fmtSec(c.recSec ?? 60)} what={c.recIntensity ?? 'leve'} />
            <div className="cardio-cycles">🔁 Alternar {n}× — {fmtSec(c.workSec ?? 60)} forte / {fmtSec(c.recSec ?? 60)} leve</div>
          </>
        ) : (
          <Row color={PHASE_COLOR.continuo} name="Ritmo contínuo" time={`${Math.max(1, c.totalMin - (c.warmupMin ?? 0) - (c.cooldownMin ?? 0))} min`} what={c.intensity ?? 'moderado'} />
        )}
        {!!c.cooldownMin && <Row color={PHASE_COLOR.desaquecimento} name="Desaquecimento" time={`${c.cooldownMin} min`} what={c.recIntensity ?? 'leve'} />}
      </div>
    </div>
  )
}
function Row({ color, name, time, what }: { color: string; name: string; time: string; what: string }) {
  return (
    <div className="cardio-row">
      <span className="dot" style={{ background: color }} />
      <span className="name">{name}</span>
      <span className="time">{time}</span>
      <span className="what">{what}</span>
    </div>
  )
}

/** Editor do bloco de cardio na ficha */
export function CardioEditor({ c, onChange }: { c: CardioPlan; onChange: (c: CardioPlan) => void }) {
  const set = (patch: Partial<CardioPlan>) => onChange({ ...c, ...patch })
  const num = (v: string, d = 0) => (v === '' ? d : Math.max(0, Number(v.replace(',', '.')) || 0))
  const mmss = (sec?: number) => `${Math.floor((sec ?? 0) / 60)}:${String((sec ?? 0) % 60).padStart(2, '0')}`
  const parseMmss = (v: string) => { const [m, s] = v.split(':'); return (Number(m) || 0) * 60 + (Number(s) || 0) }
  return (
    <div className="stack" style={{ gap: 10, marginTop: 8 }}>
      <Choice options={['intervalado', 'continuo'] as const} value={c.mode} onChange={(v) => set({ mode: v, ...(v === 'intervalado' && !c.workSec ? { workSec: 60, recSec: 90 } : {}) })}
        fmt={(v) => (v === 'intervalado' ? 'Intervalado (HIIT)' : 'Contínuo')} />
      <div className="grid-3">
        <label className="field">Total (min)<input className="input" type="number" inputMode="numeric" value={c.totalMin} onChange={(e) => set({ totalMin: num(e.target.value, 1) })} /></label>
        <label className="field">Aquecer (min)<input className="input" type="number" inputMode="numeric" value={c.warmupMin ?? 0} onChange={(e) => set({ warmupMin: num(e.target.value) })} /></label>
        <label className="field">Desaquecer (min)<input className="input" type="number" inputMode="numeric" value={c.cooldownMin ?? 0} onChange={(e) => set({ cooldownMin: num(e.target.value) })} /></label>
      </div>
      {c.mode === 'intervalado' ? (
        <>
          <div className="grid-2">
            <label className="field">Estímulo (min:seg)<input className="input" inputMode="numeric" defaultValue={mmss(c.workSec)} onBlur={(e) => set({ workSec: Math.max(10, parseMmss(e.target.value)) })} /></label>
            <label className="field">Recuperação (min:seg)<input className="input" inputMode="numeric" defaultValue={mmss(c.recSec)} onBlur={(e) => set({ recSec: Math.max(10, parseMmss(e.target.value)) })} /></label>
          </div>
          <div className="grid-2">
            <label className="field">Intensidade forte<input className="input" placeholder="8 km/h · correndo" value={c.workIntensity ?? ''} onChange={(e) => set({ workIntensity: e.target.value })} /></label>
            <label className="field">Intensidade leve<input className="input" placeholder="5 km/h · andando" value={c.recIntensity ?? ''} onChange={(e) => set({ recIntensity: e.target.value })} /></label>
          </div>
        </>
      ) : (
        <label className="field">Intensidade<input className="input" placeholder="6,5 km/h · inclinação 8% · esforço 6/10" value={c.intensity ?? ''} onChange={(e) => set({ intensity: e.target.value })} /></label>
      )}
      <CardioCard c={c} />
    </div>
  )
}

/** Cronômetro de cardio no treino guiado: fases com aviso sonoro na troca */
export function CardioRunner({ c, done, onFinish }: { c: CardioPlan; done: boolean; onFinish: (minutes: number) => void }) {
  const ps = useMemo(() => phases(c), [c])
  const total = ps.reduce((a, p) => a + p.sec, 0)
  const [elapsed, setElapsed] = useState(0) // segundos acumulados
  const [running, setRunning] = useState(false)
  const base = useRef<{ t: number; e: number } | null>(null)
  const lastPhase = useRef(-1)
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem('forge-cardio-voice') === '1' } catch { return false } })
  const toggleVoice = () => { const v = !voice; setVoice(v); try { localStorage.setItem('forge-cardio-voice', v ? '1' : '0') } catch { /* sem storage */ } unlockAudio({ sound: true, voice: v }) }

  useEffect(() => {
    if (!running) return
    base.current = { t: Date.now(), e: elapsed }
    const id = setInterval(() => setElapsed(Math.min(total, base.current!.e + (Date.now() - base.current!.t) / 1000)), 250)
    return () => clearInterval(id)
  }, [running]) // eslint-disable-line react-hooks/exhaustive-deps

  let acc = 0, idx = ps.length - 1
  for (let i = 0; i < ps.length; i++) { if (elapsed < acc + ps[i].sec) { idx = i; break } acc += ps[i].sec }
  const ph = ps[idx]
  const left = Math.max(0, acc + ph.sec - elapsed)
  const next = ps[idx + 1]

  useEffect(() => {
    if (!running || idx === lastPhase.current) return
    if (lastPhase.current >= 0) { sfx.go(); vibrate([120, 60, 120]); say(`${PHASE_NAME[ph.kind]}${ph.intensity ? `, ${ph.intensity}` : ''}`) }
    lastPhase.current = idx
  }, [idx, running, ph])
  useEffect(() => {
    if (running && elapsed >= total) { setRunning(false); sfx.victory(); onFinish(Math.round(total / 60)) }
  }, [elapsed, total, running, onFinish])

  if (done) return <div className="current-set" style={{ textAlign: 'center' }}><div className="forge-phase" style={{ color: 'var(--ok)' }}>✓ CARDIO CONCLUÍDO</div></div>
  return (
    <div className="stack" style={{ gap: 12, marginTop: 10 }}>
      <CardioCard c={c} />
      {elapsed > 0 || running ? (
        <div className="cardio-live" style={{ borderColor: PHASE_COLOR[ph.kind] }}>
          <div className="forge-phase" style={{ color: PHASE_COLOR[ph.kind] }}>{ph.label.toUpperCase()}</div>
          <div className="cardio-clock">{clockSec(left)}</div>
          {ph.intensity && <div className="cardio-int">{ph.intensity}</div>}
          <Timeline c={c} at={idx} />
          <div className="small muted">{next ? `A seguir: ${next.label}${next.intensity ? ` · ${next.intensity}` : ''}` : 'Última fase'} · total {clockSec(elapsed)} / {clockSec(total)}</div>
        </div>
      ) : null}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn primary spacer" onClick={() => { unlockAudio({ sound: true, voice }); if (!running && elapsed === 0) { sfx.go(); say(`${ps[0].label}${ps[0].intensity ? `, ${ps[0].intensity}` : ''}`); lastPhase.current = 0 } setRunning(!running) }}>
          {running ? '❚❚ Pausar' : elapsed > 0 ? '▶ Retomar' : `▶ Iniciar · ${cardioSummary(c).split(' · ')[0]}`}
        </button>
        <button className={'btn' + (voice ? '' : ' ghost')} onClick={toggleVoice} aria-label={voice ? 'Desligar voz' : 'Ligar voz'} title="A voz pausa a música no iPhone">{voice ? '🗣️ Voz' : '🔇 Voz'}</button>
        {(running || elapsed > 0) && <button className="btn" onClick={() => { const to = Math.min(total, acc + ph.sec); base.current = { t: Date.now(), e: to }; setElapsed(to) }}>Pular fase</button>}
      </div>
      <button className="btn ok block guided-done" onClick={() => { setRunning(false); onFinish(Math.max(1, Math.round(elapsed / 60)) || c.totalMin) }}>
        ✓ Concluir cardio{elapsed > 0 ? ` (${Math.max(1, Math.round(elapsed / 60))} min)` : ''}
      </button>
    </div>
  )
}
