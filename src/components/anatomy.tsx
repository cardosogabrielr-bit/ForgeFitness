import { useEffect, useState } from 'react'
import type { Exercise, Muscle } from '../db'
import { machineById, MACHINES } from '../data/maquinas'
import FOTOS from '../data/fotos.json'
import BODY from '../data/body/body.json'

/* ---------- Diagrama muscular: o que contrair / onde sentir ---------- */

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const KEYWORDS: [Muscle, RegExp][] = [
  ['Peito', /peit/], ['Costas', /costa|dorsa|latiss|trapez|romboi|lombar/], ['Ombros', /ombro|deltoi/],
  ['Bíceps', /bicep/], ['Tríceps', /tricep/], ['Antebraço', /antebra|pegada/],
  ['Quadríceps', /quadric|coxa anterior/], ['Posterior', /posterior|isquio/], ['Glúteos', /glute/],
  ['Panturrilha', /panturr|soleo|gastroc/], ['Abdômen', /abdom|core|obliq/],
]

/** Músculo principal + secundários citados no foco/padrão do exercício */
export function musclesOf(ex: Exercise): { main: Muscle; extra: Muscle[]; lombar: boolean } {
  const txt = norm([ex.focus, ex.pattern, ex.name].filter(Boolean).join(' '))
  const extra = new Set(KEYWORDS.filter(([m, re]) => m !== ex.muscle && re.test(txt)).map(([m]) => m))
  // sinergistas dos movimentos compostos
  const nm = norm(ex.name)
  if (ex.muscle === 'Peito' && /supino|press|flexao|crucifixo inclinado|mergulho|paralela/.test(nm)) { extra.add('Tríceps'); extra.add('Ombros') }
  if (ex.muscle === 'Ombros' && /desenvolvimento|press|militar|arnold/.test(nm)) extra.add('Tríceps')
  if (ex.muscle === 'Costas' && /remada|puxada|pulldown|barra fixa|pull/.test(nm)) { extra.add('Bíceps'); extra.add('Antebraço') }
  if (ex.muscle === 'Quadríceps' && /agach|leg press|afundo|passada|bulgaro|hack|avanco|step/.test(nm)) extra.add('Glúteos')
  if ((ex.muscle === 'Posterior' || ex.muscle === 'Glúteos') && /stiff|terra|rdl|levantamento/.test(nm)) { extra.add('Glúteos'); extra.add('Posterior') }
  if (ex.muscle === 'Glúteos' && /agach|afundo|passada|bulgaro|avanco|step|leg press/.test(nm)) extra.add('Quadríceps')
  extra.delete(ex.muscle)
  return { main: ex.muscle, extra: [...extra], lombar: /lombar|eretor|hiperext|banco romano|terra|good morning|bom dia/.test(txt) }
}

/* Desenho do corpo: caminhos do react-native-body-highlighter (MIT, © Hicham ELABBASSI) — ver src/data/body/ */

type Slug = string
const SLUGS: Record<Muscle, Slug[]> = {
  Peito: ['chest'], Costas: ['upper-back', 'trapezius'], Ombros: ['deltoids'], Bíceps: ['biceps'],
  Tríceps: ['triceps'], Antebraço: ['forearm'], Abdômen: ['abs', 'obliques'], Quadríceps: ['quadriceps'],
  Posterior: ['hamstring'], Glúteos: ['gluteal'], Panturrilha: ['calves'], Cardio: [], Mobilidade: [],
} as Record<Muscle, Slug[]>
const NEUTRAL = new Set(['head', 'hair', 'hands', 'feet', 'neck', 'knees', 'ankles'])
const VIEWBOX = {
  male_front: '0 0 724 1448', male_back: '724 0 724 1448',
  female_front: '-50 -40 734 1538', female_back: '756 0 774 1448',
} as const
type View = keyof typeof VIEWBOX
const body = BODY as Record<View, { slug: string; paths: string[] }[]>

function Figure({ view, main, extra, label }: { view: View; main: Set<Slug>; extra: Set<Slug>; label: string }) {
  return (
    <figure className="mm-fig">
      <svg viewBox={VIEWBOX[view]} role="img" aria-label={label}>
        {body[view].map((p) => {
          const cls = main.has(p.slug) ? 'mm-main' : extra.has(p.slug) ? 'mm-extra' : NEUTRAL.has(p.slug) ? 'mm-neutral' : 'mm-muscle'
          return p.paths.map((d, i) => <path key={p.slug + i} d={d} className={cls} />)
        })}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  )
}

export function MuscleMap({ main, extra = [], cue, female, lombar }: { main: Muscle; extra?: Muscle[]; cue?: string; female?: boolean; lombar?: boolean }) {
  if (main === 'Mobilidade') return null
  const cardio = main === 'Cardio'
  const mainS = new Set(SLUGS[main] ?? [])
  const extraS = new Set(extra.flatMap((m) => SLUGS[m] ?? []).filter((x) => !mainS.has(x)))
  if (lombar) (main === 'Costas' ? mainS : extraS).add('lower-back')
  // Cardio: destaca o corpo todo de leve (pernas trabalham mais)
  if (cardio) ['quadriceps', 'hamstring', 'calves', 'gluteal'].forEach((x) => extraS.add(x))
  const [fem, setFem] = useState(!!female)
  useEffect(() => setFem(!!female), [female])
  const g = fem ? 'female' : 'male'
  return (
    <div className="muscle-map">
      <div className="mm-switch" role="group" aria-label="Corpo">
        <button className={!fem ? 'on' : ''} onClick={() => setFem(false)}>Masculino</button>
        <button className={fem ? 'on' : ''} onClick={() => setFem(true)}>Feminino</button>
      </div>
      <div className="mm-figs">
        <Figure view={`${g}_front` as View} main={mainS} extra={extraS} label="Frente" />
        <Figure view={`${g}_back` as View} main={mainS} extra={extraS} label="Costas" />
      </div>
      <div className="small mm-legend">
        <div><span className="mm-dot" /> <strong>{cardio ? 'Cardio: coração, pulmões e pernas' : `Contraia: ${main}`}</strong></div>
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
