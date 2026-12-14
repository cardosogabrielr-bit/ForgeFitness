import { useEffect, useState } from 'react'
import { adminGrant, adminList, adminRevoke, refreshPremium, type Cortesia } from '../cloud/premium'

const PRAZOS: { label: string; dias: number | null }[] = [
  { label: '1 mês', dias: 30 }, { label: '3 meses', dias: 90 }, { label: '1 ano', dias: 365 }, { label: 'Sem prazo', dias: null },
]

/** Painel do dono do app: dar e tirar Premium de cortesia (o servidor só aceita a conta admin) */
export function AdminPanel() {
  const [email, setEmail] = useState('')
  const [prazo, setPrazo] = useState(0)
  const [lista, setLista] = useState<Cortesia[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)

  const load = () => adminList().then(setLista).catch((e) => setMsg({ ok: false, t: e.message }))
  useEffect(() => { load() }, [])

  const run = async (f: () => Promise<unknown>, okMsg: string) => {
    setBusy(true); setMsg(null)
    try { await f(); setMsg({ ok: true, t: okMsg }); await load(); refreshPremium().catch(() => undefined) }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }) } finally { setBusy(false) }
  }
  const grant = () => {
    const e = email.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return setMsg({ ok: false, t: 'E-mail inválido.' })
    const p = PRAZOS[prazo]
    run(() => adminGrant(e, p.dias), `Premium liberado para ${e} (${p.label.toLowerCase()}).`).then(() => setEmail(''))
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="small muted">Dê Premium de cortesia: sem anúncios e IA sem vídeos. A pessoa precisa ter entrado no app uma vez com esse e-mail. Dar de novo soma ao prazo atual.</div>
      <input className="input" type="email" placeholder="email@da.pessoa" value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="row wrap" style={{ gap: 6 }}>
        {PRAZOS.map((p, i) => <button key={p.label} className={'chip' + (i === prazo ? ' on' : '')} onClick={() => setPrazo(i)}>{p.label}</button>)}
      </div>
      <button className="btn primary" disabled={busy} onClick={grant}>{busy ? '…' : '👑 Dar Premium'}</button>
      {msg && <div className="small" style={{ color: msg.ok ? 'var(--ok)' : 'var(--danger)' }}>{msg.t}</div>}

      <strong style={{ marginTop: 6 }}>Cortesias ({lista?.length ?? '…'})</strong>
      <div className="list">
        {lista?.length === 0 && <div className="small muted">Ninguém ainda.</div>}
        {lista?.map((c) => (
          <div key={c.uid} className="list-item">
            <div className="spacer" style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.nome || c.email}</div>
              <div className="small muted">{c.email} · {c.semPrazo ? 'sem prazo' : `${c.ativo ? 'até' : 'expirou em'} ${new Date(c.ate).toLocaleDateString('pt-BR')}`}</div>
            </div>
            <button className="btn ghost sm" disabled={busy}
              onClick={() => confirm(`Tirar o Premium de ${c.email}?`) && run(() => adminRevoke(c.email), `Premium removido de ${c.email}.`)}>Tirar</button>
          </div>
        ))}
      </div>
    </div>
  )
}
