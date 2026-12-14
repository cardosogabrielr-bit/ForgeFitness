import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCloud } from '../components/account'
import { cancelPremium, refreshPremium, subscribe, usePremium, verifyPremium } from '../cloud/premium'
import { Ico, Icon } from '../ui'

const BENEFITS = [
  ['block', 'Sem anúncios', 'Nada de banner nem tela cheia depois do treino.'],
  ['ai', 'IA sem vídeos', 'Até 10 fichas com IA por mês, na hora.'],
  ['crown', 'Selo no ranking', 'Coroa ao lado do seu apelido.'],
  ['stats', 'Estatísticas avançadas', 'Análises extras da sua evolução (em breve).'],
]
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function Premium() {
  const nav = useNavigate()
  const cloud = useCloud()
  const st = usePremium()
  const [plano, setPlano] = useState<'mensal' | 'anual'>('anual')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const retorno = new URLSearchParams(location.hash.split('?')[1] ?? '').has('retorno')

  useEffect(() => { setEmail(cloud.user?.email ?? '') }, [cloud.user?.email])
  useEffect(() => {
    if (!cloud.user) return
    const f = retorno ? verifyPremium : refreshPremium
    f().catch((e) => setErr(e.message))
    // o Mercado Pago pode levar alguns segundos para confirmar
    if (retorno) { const t = setTimeout(() => verifyPremium().catch(() => undefined), 6000); return () => clearTimeout(t) }
  }, [cloud.user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (label: string, f: () => Promise<unknown>) => {
    setBusy(label); setErr(null)
    try { await f() } catch (e) { setErr((e as Error).message) } finally { setBusy(null) }
  }
  const precos = st?.precos ?? { mensal: 14.9, anual: 119.9 }
  const ativo = !!st?.ativo && st.ate > Date.now()

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row"><button className="btn ghost sm" onClick={() => nav(-1)}><Icon.back /> Voltar</button></div>
      <h1 style={{ margin: 0 }}><Ico n="crown" />FORGE Premium</h1>

      {ativo ? (
        <div className="card stack" style={{ borderColor: 'var(--accent)', gap: 8 }}>
          <strong>Você é Premium <Ico n="party" /></strong>
          <div className="small muted">
            {st?.plano === 'cortesia' ? 'Premium de cortesia' : `Plano ${st?.plano ?? '—'}`} · {st!.ate > Date.UTC(2099, 0, 1) ? 'sem prazo' : `válido até ${new Date(st!.ate).toLocaleDateString('pt-BR')}`}
            {st?.status === 'cancelled' ? ' · assinatura cancelada (não renova)' : st?.status === 'authorized' ? ' · renova automaticamente' : ''}
          </div>
          {st?.status === 'authorized' && (
            <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} disabled={!!busy}
              onClick={() => confirm('Cancelar a renovação? Você continua Premium até o fim do período pago.') && run('c', cancelPremium)}>
              {busy === 'c' ? '…' : 'Cancelar renovação'}
            </button>
          )}
        </div>
      ) : retorno ? (
        <div className="card"><Ico n="wait" />Confirmando seu pagamento com o Mercado Pago… <button className="btn ghost sm" onClick={() => run('v', verifyPremium)}>{busy === 'v' ? '…' : 'Verificar de novo'}</button></div>
      ) : null}

      <div className="card stack" style={{ gap: 12 }}>
        {BENEFITS.map(([i, t, d]) => (
          <div key={t} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
            <Ico n={i} />
            <div><strong>{t}</strong><div className="small muted">{d}</div></div>
          </div>
        ))}
      </div>

      {!ativo && (
        !cloud.user ? <div className="card">Entre na sua conta (Perfil) para assinar.</div> : (
          <div className="card stack" style={{ gap: 12 }}>
            <div className="row" style={{ gap: 8 }}>
              {(['anual', 'mensal'] as const).map((p) => (
                <button key={p} className={'plan-opt spacer' + (plano === p ? ' on' : '')} onClick={() => setPlano(p)}>
                  <div style={{ fontWeight: 800 }}>{p === 'anual' ? 'Anual' : 'Mensal'}</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>{brl(precos[p])}</div>
                  <div className="small muted">{p === 'anual' ? `${brl(precos.anual / 12)}/mês · economize ${Math.round((1 - precos.anual / (precos.mensal * 12)) * 100)}%` : 'cancele quando quiser'}</div>
                </button>
              ))}
            </div>
            <label className="small muted">E-mail da sua conta Mercado Pago (precisa ser o mesmo no pagamento)
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
            </label>
            <button className="btn primary block" style={{ minHeight: 52 }} disabled={!!busy} onClick={() => run('s', () => subscribe(plano, email))}>
              {busy === 's' ? 'Abrindo o Mercado Pago…' : `Assinar ${plano} com Mercado Pago`}
            </button>
            <div className="small muted">Pagamento seguro pelo Mercado Pago (cartão de crédito ou saldo). Renovação automática; cancele quando quiser aqui nesta tela.</div>
          </div>
        )
      )}
      {err && <div className="card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>{err}</div>}
    </div>
  )
}
