import { useProfile } from './hooks'
import { MachinePhoto, MuscleMap, musclesOf, youtubeEmbed, youtubeStart } from './components/anatomy'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { byTierThenName, db, MUSCLES, type Exercise } from './db'

/* ---------- Ícones (SVG inline, sem dependências) ---------- */
const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
export const Icon = {
  dumbbell: () => <svg viewBox="0 0 24 24" {...p}><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" /></svg>,
  list: () => <svg viewBox="0 0 24 24" {...p}><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>,
  book: () => <svg viewBox="0 0 24 24" {...p}><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2.5zM20 19v3H6" /></svg>,
  chart: () => <svg viewBox="0 0 24 24" {...p}><path d="M3 3v18h18M7 15l4-4 3 3 5-6" /></svg>,
  plus: () => <svg viewBox="0 0 24 24" {...p}><path d="M12 5v14M5 12h14" /></svg>,
  check: () => <svg viewBox="0 0 24 24" {...p} strokeWidth={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  trash: () => <svg viewBox="0 0 24 24" {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>,
  up: () => <svg viewBox="0 0 24 24" {...p}><path d="M6 15l6-6 6 6" /></svg>,
  down: () => <svg viewBox="0 0 24 24" {...p}><path d="M6 9l6 6 6-6" /></svg>,
  back: () => <svg viewBox="0 0 24 24" {...p}><path d="M15 18l-6-6 6-6" /></svg>,
  play: () => <svg viewBox="0 0 24 24" {...p}><path d="M7 5l12 7-12 7z" /></svg>,
  x: () => <svg viewBox="0 0 24 24" {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  copy: () => <svg viewBox="0 0 24 24" {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></svg>,
  user: () => <svg viewBox="0 0 24 24" {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></svg>,
  search: () => <svg viewBox="0 0 24 24" {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>,
  bell: () => <svg viewBox="0 0 24 24" {...p}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>,
  swap: () => <svg viewBox="0 0 24 24" {...p}><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>,
}

/**
 * Lugar reservado para um ícone (por enquanto invisível e sem ocupar espaço).
 * Para dar vida a um ícone depois, basta estilizar `.ico[data-ico="nome"]` ou trocar este componente.
 */
export const Ico = ({ n }: { n: string }) => <span className="ico" data-ico={n} aria-hidden="true" />

export const initials = (name: string) =>
  name.split(/\s+/).filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || name.slice(0, 2).toUpperCase()

/* ---------- Mapa de exercícios ---------- */
export function useExerciseMap() {
  const list = useLiveQuery(() => db.exercises.toArray(), [])
  return useMemo(() => new Map((list ?? []).map((e) => [e.id, e])), [list])
}

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <h2>{title}</h2>
          <div className="spacer" />
          <button className="btn icon ghost" onClick={onClose} aria-label="Fechar"><Icon.x /></button>
        </div>
        <div className="body">{children}</div>
        {footer && <div style={{ marginTop: 12 }}>{footer}</div>}
      </div>
    </div>
  )
}

/* ---------- Seletor de exercícios (multi) ---------- */
export function ExercisePicker({ onClose, onPick }: { onClose: () => void; onPick: (ids: string[]) => void }) {
  const all = useLiveQuery(() => db.exercises.toArray(), []) ?? []
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const [sel, setSel] = useState<string[]>([])
  const filtered = filterExercises(all, q, muscle)
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  return (
    <Modal
      title="Adicionar exercícios"
      onClose={onClose}
      footer={
        <button className="btn primary block" disabled={!sel.length} onClick={() => onPick(sel)}>
          Adicionar {sel.length ? `(${sel.length})` : ''}
        </button>
      }
    >
      <div className="stack">
        <input className="input" placeholder="Buscar exercício…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <MuscleChips value={muscle} onChange={setMuscle} />
        <div className="list">
          {filtered.map((e) => (
            <div key={e.id} className={'list-item pick' + (sel.includes(e.id) ? ' sel' : '')} onClick={() => toggle(e.id)}>
              <div className="avatar">{sel.includes(e.id) ? sel.indexOf(e.id) + 1 : initials(e.name)}</div>
              <div className="spacer">
                <div style={{ fontWeight: 600 }}>{e.name}</div>
                <div className="small muted">{e.focus ?? e.muscle} · {e.equipment}</div>
              </div>
              <TierBadge tier={e.tier} />
            </div>
          ))}
          {!filtered.length && <p className="muted small">Nenhum exercício encontrado. Crie um na Biblioteca.</p>}
        </div>
      </div>
    </Modal>
  )
}

export function MuscleChips({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div className="chips">
      <button className={'chip' + (value === null ? ' on' : '')} onClick={() => onChange(null)}>Todos</button>
      {MUSCLES.map((m) => (
        <button key={m} className={'chip' + (value === m ? ' on' : '')} onClick={() => onChange(value === m ? null : m)}>{m}</button>
      ))}
    </div>
  )
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export function filterExercises(all: Exercise[], q: string, muscle: string | null) {
  const nq = norm(q.trim())
  return all
    .filter((e) => !e.hidden && (!muscle || e.muscle === muscle) &&
      (!nq || norm(e.name).includes(nq) || (e.nameEn && norm(e.nameEn).includes(nq))))
    .sort(byTierThenName)
}

/* ---------- Tier ---------- */
const TIER_COLORS: Record<string, string> = {
  'S+': '#ff6b2c', S: '#ff9a3c', A: '#3ccf8e', B: '#4ea8ff', C: '#a28bff', D: '#8d95a6', F: '#ff5c6c',
}
export function TierBadge({ tier }: { tier?: string }) {
  if (!tier) return null
  const c = TIER_COLORS[tier] ?? '#8d95a6'
  return <span className="tier" style={{ color: c, background: c + '22', borderColor: c + '55' }}>{tier}</span>
}

/* ---------- Ficha técnica do exercício (catálogo) ---------- */
function SettingsLine({ ex }: { ex: Exercise }) {
  const items = Object.entries(ex.settings ?? {}).filter(([, v]) => v)
  if (!items.length && !ex.brand) return null
  return (
    <div className="settings-line">
      <Ico n="settings" />{ex.brand && <strong>{ex.brand}{items.length ? ' · ' : ''}</strong>}
      {items.map(([k, v]) => <span key={k}>{k}: <strong>{v}</strong></span>)}
    </div>
  )
}

export function ExerciseVideo({ ex }: { ex: Exercise }) {
  const [open, setOpen] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const start = ex.videoUrl ? youtubeStart(ex.videoUrl) : 0
  // No iPhone o player ignora o "start" do link: quando o vídeo começa a tocar, pula para o trecho do exercício
  useEffect(() => {
    if (!open || !start) return
    let seeked = false
    const send = (msg: object) => frame.current?.contentWindow?.postMessage(JSON.stringify(msg), '*')
    const onMsg = (e: MessageEvent) => {
      if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return
      let d: { event?: string; info?: { playerState?: number; currentTime?: number } }
      try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
      const st = d.info?.playerState
      const t = d.info?.currentTime
      if (!seeked && (st === 1 || st === 3) && (t == null || Math.abs(t - start) > 5)) {
        seeked = true
        send({ event: 'command', func: 'seekTo', args: [start, true] })
      } else if (!seeked && st === 1) seeked = true
    }
    window.addEventListener('message', onMsg)
    const hello = setInterval(() => send({ event: 'listening', id: 'forge-video' }), 500)
    const stop = setTimeout(() => clearInterval(hello), 15000)
    return () => { window.removeEventListener('message', onMsg); clearInterval(hello); clearTimeout(stop) }
  }, [open, start])
  if (!ex.videoUrl) return null
  const embed = youtubeEmbed(ex.videoUrl)
  const label = <><Icon.play /> Ver no vídeo{ex.videoTime ? ` (${ex.videoTime})` : ''}</>
  if (!embed) return <a className="btn sm" href={ex.videoUrl} target="_blank" rel="noreferrer" style={{ alignSelf: 'flex-start' }}>{label}</a>
  return (
    <>
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <Modal title={ex.name} onClose={() => setOpen(false)}>
          <div className="video-frame">
            <iframe ref={frame} src={embed} title={ex.name} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            {ex.videoTime && <>O trecho do exercício começa em <strong>{ex.videoTime}</strong>. </>}
            <a href={ex.videoUrl} target="_blank" rel="noreferrer">Abrir no YouTube ↗</a>
          </div>
        </Modal>
      )}
    </>
  )
}

export function ExerciseInfo({ ex }: { ex: Exercise }) {
  const profile = useProfile()
  const { main, extra, lombar } = musclesOf(ex)
  const visuals = (
    <>
      <MachinePhoto ex={ex} />
      <MuscleMap main={main} extra={extra} lombar={lombar} cue={ex.focus} female={profile?.sex === 'Feminino'} />
    </>
  )
  if (!ex.catalog) {
    return (
      <div className="stack" style={{ gap: 8 }}>
        {visuals}
        {ex.equipmentDetail && <div className="small muted">{ex.equipmentDetail}</div>}
        <SettingsLine ex={ex} />
        {ex.notes && <p className="small" style={{ margin: 0 }}>{ex.notes}</p>}
      </div>
    )
  }
  return (
    <div className="stack" style={{ gap: 10 }}>
      {visuals}
      <SettingsLine ex={ex} />
      <div className="row wrap">
        <TierBadge tier={ex.tier} />
        {ex.highlight && <span className="tag accent">★ {ex.highlight}</span>}
        {ex.nameEn && <span className="small muted">{ex.nameEn}</span>}
      </div>
      <dl className="info">
        {ex.pattern && <><dt>Movimento</dt><dd>{ex.pattern}</dd></>}
        {ex.equipmentDetail && <><dt>Equipamento</dt><dd>{ex.equipmentDetail}</dd></>}
      </dl>
      {ex.tips && <div className="tip"><Ico n="tip" />{ex.tips}</div>}
      <ExerciseVideo ex={ex} />
    </div>
  )
}

/* ---------- Timer de descanso global ---------- */
interface TimerCtx { start: (seconds: number) => void; stop: () => void }
const Ctx = createContext<TimerCtx>({ start: () => {}, stop: () => {} })
export const useRestTimer = () => useContext(Ctx)

function beep() {
  try {
    const ac = new AudioContext()
    ;[0, 0.25, 0.5].forEach((t) => {
      const o = ac.createOscillator(); const g = ac.createGain()
      o.frequency.value = 880; o.connect(g); g.connect(ac.destination)
      g.gain.setValueAtTime(0.25, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t + 0.2)
      o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.2)
    })
  } catch { /* sem áudio */ }
  navigator.vibrate?.([200, 100, 200])
}

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [end, setEnd] = useState<number | null>(null)
  const [total, setTotal] = useState(0)
  const [now, setNow] = useState(Date.now())
  const fired = useRef(false)

  useEffect(() => {
    if (!end) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [end])

  const left = end ? Math.round((end - now) / 1000) : 0
  useEffect(() => {
    if (end && left <= 0 && !fired.current) { fired.current = true; beep() }
  }, [end, left])

  const start = useCallback((s: number) => { fired.current = false; setTotal(s); setNow(Date.now()); setEnd(Date.now() + s * 1000) }, [])
  const stop = useCallback(() => setEnd(null), [])
  const value = useMemo(() => ({ start, stop }), [start, stop])
  const abs = Math.abs(left)
  const fmt = `${left < 0 ? '+' : ''}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`

  return (
    <Ctx.Provider value={value}>
      {children}
      {end && (
        <div className={'timer' + (left <= 0 ? ' over' : '')}>
          <div>
            <div className="small muted" style={{ fontWeight: 600 }}>{left > 0 ? 'Descanso' : 'Bora, próxima série!'}</div>
            <div className="t">{fmt}</div>
          </div>
          <div className="spacer">
            <div className="progress-bar"><div style={{ width: `${Math.min(100, Math.max(0, (1 - left / total) * 100))}%` }} /></div>
          </div>
          <button className="btn sm" onClick={() => setEnd((e) => (e ?? Date.now()) + 15000)}>+15s</button>
          <button className="btn icon sm ghost" onClick={stop} aria-label="Fechar timer"><Icon.x /></button>
        </div>
      )}
    </Ctx.Provider>
  )
}

export const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
export const fmtDuration = (ms: number) => {
  const m = Math.round(ms / 60000)
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`
}
export const fmtKg = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} t` : `${Math.round(n)} kg`)
