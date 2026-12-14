import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../hooks'
import { CATS, linksOf, RECS, storeLabel, type Rec } from '../data/recomendacoes'
import { track } from '../cloud/analytics'
import { Ico, Icon } from '../ui'

/** Produtos que combinam com o objetivo e as lesões/dores do perfil */
function forYou(recs: Rec[], keys: string[]) {
  const k = keys.map((x) => x.toLowerCase())
  return recs.filter((r) => r.tags?.some((t) => k.some((x) => x.includes(t.toLowerCase()))))
}

function Card({ r }: { r: Rec }) {
  return (
    <div className="card rec-card">
      <div className="rec-emoji">{r.emoji}</div>
      <div className="spacer" style={{ minWidth: 0 }}>
        <strong>{r.title}</strong>
        <div className="small muted">{r.why}</div>
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          {linksOf(r).map((l) => (
            <a key={l.store} className="btn sm" href={l.url} target="_blank" rel="noopener sponsored"
              onClick={() => track('affiliate_click', { item: r.id, store: l.store })}>
              Ver na {storeLabel(l.store)} ↗
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Recommendations() {
  const nav = useNavigate()
  const profile = useProfile()
  const [cat, setCat] = useState<string>('Todos')
  const keys = useMemo(() => [profile?.goal ?? '', ...((profile?.health?.injuries ?? []).map((i) => i.region))], [profile])
  const mine = forYou(RECS, keys).slice(0, 4)
  const list = RECS.filter((r) => cat === 'Todos' || r.cat === cat)

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row"><button className="btn ghost sm" onClick={() => nav(-1)}><Icon.back /> Voltar</button></div>
      <h1 style={{ margin: 0 }}><Ico n="cart" />Recomendados</h1>
      <p className="small muted" style={{ margin: 0 }}>Itens que ajudam no treino, escolhidos pelo FORGE. Alguns links são de afiliado: se você comprar, o FORGE pode receber uma comissão, sem custo extra para você. Isso ajuda a manter o app grátis. <Ico n="strength" /></p>

      {mine.length > 0 && cat === 'Todos' && (
        <>
          <h3 style={{ margin: '6px 0 0' }}>Para o seu treino</h3>
          {mine.map((r) => <Card key={'m' + r.id} r={r} />)}
        </>
      )}

      <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
        {['Todos', ...CATS].map((c) => <button key={c} className={'chip' + (c === cat ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      {(cat === 'Todos' ? CATS : [cat]).map((c) => (
        <div key={c} className="stack" style={{ gap: 10 }}>
          {cat === 'Todos' && <h3 style={{ margin: '6px 0 0' }}>{c}</h3>}
          {list.filter((r) => r.cat === c).map((r) => <Card key={r.id} r={r} />)}
        </div>
      ))}
      <p className="small muted">Suplementos: converse com um nutricionista ou médico antes de começar.</p>
    </div>
  )
}
