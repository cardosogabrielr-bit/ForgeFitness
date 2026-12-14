import { useState } from 'react'
import type { Exercise, Muscle } from '../db'
import { machineById, MACHINES } from '../data/maquinas'
import FOTOS from '../data/fotos.json'

/* ---------- Diagrama muscular: o que contrair / onde sentir ---------- */

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const KEYWORDS: [Muscle, RegExp][] = [
  ['Peito', /peit/], ['Costas', /costa|dorsa|latiss|trapez|romboi|lombar/], ['Ombros', /ombro|deltoi/],
  ['Bíceps', /bicep/], ['Tríceps', /tricep/], ['Antebraço', /antebra|pegada/],
  ['Quadríceps', /quadric|coxa anterior/], ['Posterior', /posterior|isquio/], ['Glúteos', /glute/],
  ['Panturrilha', /panturr|soleo|gastroc/], ['Abdômen', /abdom|core|obliq/],
]

/** Músculo principal + secundários citados no foco/padrão do exercício */
export function musclesOf(ex: Exercise): { main: Muscle; extra: Muscle[] } {
  const txt = norm([ex.focus, ex.pattern, ex.name].filter(Boolean).join(' '))
  const extra = KEYWORDS.filter(([m, re]) => m !== ex.muscle && re.test(txt)).map(([m]) => m)
  return { main: ex.muscle, extra }
}

type Shape = { t: 'e'; x: number; y: number; rx: number; ry: number } | { t: 'r'; x: number; y: number; w: number; h: number }
const e = (x: number, y: number, rx: number, ry: number): Shape => ({ t: 'e', x, y, rx, ry })
const pair = (cx: number, dx: number, y: number, rx: number, ry: number) => [e(cx - dx, y, rx, ry), e(cx + dx, y, rx, ry)]

// Frente centrada em x=50, costas em x=150 (viewBox 200×190)
const F = 50, B = 150
const REGIONS: Partial<Record<Muscle, Shape[]>> = {
  Peito: pair(F, 9, 50, 9, 7),
  Ombros: [...pair(F, 20, 41, 7, 6), ...pair(B, 20, 41, 7, 6)],
  Bíceps: pair(F, 25, 61, 4.5, 9),
  Antebraço: [...pair(F, 28, 83, 4, 10), ...pair(B, 28, 83, 4, 10)],
  Abdômen: [{ t: 'r', x: F - 8, y: 59, w: 16, h: 28 }],
  Quadríceps: pair(F, 8, 116, 7, 18),
  Costas: [...pair(B, 9, 56, 9, 14), e(B, 40, 10, 5)],
  Tríceps: pair(B, 25, 61, 4.5, 9),
  Glúteos: pair(B, 7, 98, 7.5, 7.5),
  Posterior: pair(B, 8, 122, 6, 15),
  Panturrilha: [...pair(B, 8, 154, 5, 11), ...pair(F, 8, 154, 4, 10)],
}

function Body({ cx }: { cx: number }) {
  return (
    <g className="body-base">
      <circle cx={cx} cy={17} r={10} />
      <rect x={cx - 4} y={26} width={8} height={7} rx={2} />
      <rect x={cx - 17} y={33} width={34} height={58} rx={11} />
      <rect x={cx - 31} y={35} width={10} height={60} rx={5} transform={`rotate(6 ${cx - 26} 35)`} />
      <rect x={cx + 21} y={35} width={10} height={60} rx={5} transform={`rotate(-6 ${cx + 26} 35)`} />
      <rect x={cx - 16} y={86} width={15} height={92} rx={7} />
      <rect x={cx + 1} y={86} width={15} height={92} rx={7} />
    </g>
  )
}

const draw = (s: Shape, k: string, cls: string) =>
  s.t === 'e'
    ? <ellipse key={k} className={cls} cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} />
    : <rect key={k} className={cls} x={s.x} y={s.y} width={s.w} height={s.h} rx={5} />

export function MuscleMap({ main, extra = [], cue }: { main: Muscle; extra?: Muscle[]; cue?: string }) {
  if (main === 'Mobilidade') return null
  const cardio = main === 'Cardio'
  return (
    <div className="muscle-map">
      <svg viewBox="0 0 200 190" role="img" aria-label={`Músculo alvo: ${main}`}>
        <Body cx={F} /><Body cx={B} />
        {extra.flatMap((m) => (REGIONS[m] ?? []).map((s, i) => draw(s, m + i, 'm-extra')))}
        {(REGIONS[main] ?? []).map((s, i) => draw(s, main + i, 'm-main'))}
        {cardio && <text x={F - 9} y={56} fontSize={14}>❤️</text>}
        <text x={F} y={188} className="m-label">FRENTE</text>
        <text x={B} y={188} className="m-label">COSTAS</text>
      </svg>
      <div className="small">
        <div><span className="mm-dot" /> <strong>{cardio ? 'Coração e pulmões' : `Contraia: ${main}`}</strong></div>
        {extra.length > 0 && <div><span className="mm-dot extra" /> Também trabalha: {extra.join(', ')}</div>}
        {cue && <div className="muted" style={{ marginTop: 4 }}>Sinta: {cue}</div>}
      </div>
    </div>
  )
}

/* ---------- Foto do equipamento (licenças abertas, com crédito) ---------- */

type Foto = { url: string; author: string; license: string; page: string }
const fotos = FOTOS as Record<string, Foto[]>

export function machinePhotos(ex: Exercise): Foto[] {
  const m = ex.machineId ? machineById.get(ex.machineId) : MACHINES.find((mc) => mc.movements.some((mv) => mv.ids?.includes(ex.id)))
  return m ? fotos[m.id] ?? [] : []
}

export function MachinePhoto({ ex, id }: { ex?: Exercise; id?: string }) {
  const list = id ? fotos[id] ?? [] : ex ? machinePhotos(ex) : []
  const [i, setI] = useState(0)
  const [broken, setBroken] = useState<Set<number>>(new Set())
  const ok = list.map((_, k) => k).filter((k) => !broken.has(k))
  if (!ok.length) return null
  const k = ok.includes(i) ? i : ok[0]
  const f = list[k]
  return (
    <figure className="machine-photo">
      <img src={f.url} alt="Foto do equipamento" loading="lazy" referrerPolicy="no-referrer"
        onClick={() => ok.length > 1 && setI(ok[(ok.indexOf(k) + 1) % ok.length])}
        onError={() => setBroken(new Set(broken).add(k))} />
      <figcaption>
        Foto: <a href={f.page} target="_blank" rel="noreferrer">{f.author}</a> · {f.license}
        {ok.length > 1 && <> · {ok.indexOf(k) + 1}/{ok.length} (toque para trocar)</>}
      </figcaption>
    </figure>
  )
}

/* ---------- Vídeo do exercício dentro do app (YouTube embutido no trecho certo) ---------- */

/** Segundo de início do link (t=33900s, t=1h2m3s, start=…) */
export function youtubeStart(url: string): number {
  try {
    const u = new URL(url)
    const t = u.searchParams.get('t') ?? u.searchParams.get('start') ?? (u.hash.match(/t=([^&]+)/)?.[1] ?? '')
    const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/)
    return m ? (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0)) : 0
  } catch { return 0 }
}

export function youtubeEmbed(url: string): string | null {
  try {
    const u = new URL(url)
    let id = ''
    if (u.hostname.includes('youtu.be')) id = u.pathname.slice(1)
    else if (u.hostname.includes('youtube.com')) id = u.searchParams.get('v') ?? u.pathname.split('/').pop() ?? ''
    if (!id) return null
    const start = youtubeStart(url)
    return `https://www.youtube.com/embed/${id}?playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${start ? `&start=${start}` : ''}`
  } catch { return null }
}
