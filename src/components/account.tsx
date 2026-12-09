import { Capacitor } from '@capacitor/core'
import { useState, useSyncExternalStore } from 'react'
import { cloudConfigured } from '../cloud/config'
import {
  authMessage, cloudStore, resetPassword, signInEmail, signInGoogle, signOutCloud, signUpEmail, syncNow,
} from '../cloud/sync'
import { Modal } from '../ui'

export const useCloud = () => useSyncExternalStore(cloudStore.subscribe, cloudStore.get)

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
)

/** Formulário de login/cadastro (Google + e-mail e senha) */
export function LoginPanel({ onDone }: { onDone?: () => void }) {
  const [mode, setMode] = useState<'entrar' | 'criar' | 'esqueci'>('entrar')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const run = async (fn: () => Promise<void>, okText?: string) => {
    setBusy(true); setMsg(null)
    try { await fn(); if (okText) setMsg({ ok: true, text: okText }); else onDone?.() }
    catch (e) { setMsg({ ok: false, text: authMessage(e) }) }
    finally { setBusy(false) }
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === 'entrar') run(() => signInEmail(email, password))
    else if (mode === 'criar') run(() => signUpEmail(name, email, password))
    else run(() => resetPassword(email), 'Enviamos um link para redefinir a senha. Confira seu e-mail (e o spam).')
  }

  if (!cloudConfigured) return <p className="small muted" style={{ margin: 0 }}>O login ainda não foi configurado nesta versão do app.</p>

  return (
    <div className="stack" style={{ gap: 12 }}>
      {mode !== 'esqueci' && !Capacitor.isNativePlatform() && (
        <>
          <button className="btn block google-btn" disabled={busy} onClick={() => run(signInGoogle)}>
            <GoogleLogo /> Continuar com Google
          </button>
          <div className="or"><span>ou com e-mail</span></div>
        </>
      )}
      <form className="stack" style={{ gap: 10 }} onSubmit={submit}>
        {mode === 'criar' && (
          <label className="field">Nome<input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        )}
        <label className="field">E-mail
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'esqueci' && (
          <label className="field">Senha
            <input className="input" type="password" required minLength={6}
              autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        <button className="btn primary block" type="submit" disabled={busy}>
          {busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Enviar link de redefinição'}
        </button>
      </form>
      {msg && <div className="tip" style={msg.ok ? undefined : { background: 'rgba(255,92,108,.14)', color: 'var(--danger)' }}>{msg.text}</div>}
      <div className="row wrap small" style={{ justifyContent: 'center', gap: 14 }}>
        {mode !== 'entrar' && <button className="linklike" onClick={() => { setMode('entrar'); setMsg(null) }}>Já tenho conta</button>}
        {mode !== 'criar' && <button className="linklike" onClick={() => { setMode('criar'); setMsg(null) }}>Criar conta</button>}
        {mode === 'entrar' && <button className="linklike" onClick={() => { setMode('esqueci'); setMsg(null) }}>Esqueci a senha</button>}
      </div>
    </div>
  )
}

const STATUS: Record<string, { label: string; color: string }> = {
  syncing: { label: 'Sincronizando…', color: 'var(--accent)' },
  synced: { label: 'Sincronizado', color: 'var(--ok)' },
  offline: { label: 'Offline: sincroniza quando voltar a internet', color: 'var(--muted)' },
  error: { label: 'Erro ao sincronizar', color: 'var(--danger)' },
}

/** Cartão "Conta" do Perfil */
export function AccountCard() {
  const cloud = useCloud()
  const [leaving, setLeaving] = useState(false)
  if (cloud.status === 'off') return null

  if (!cloud.user) {
    return (
      <div className="card stack">
        <div>
          <h3>Entre para sincronizar</h3>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Use o FORGE no celular e no PC com os mesmos dados. Sem conta, tudo continua funcionando só neste aparelho.
          </p>
        </div>
        <LoginPanel />
      </div>
    )
  }

  const st = STATUS[cloud.status] ?? STATUS.synced
  return (
    <div className="card stack">
      <div className="row">
        {cloud.user.photo
          ? <img className="avatar" src={cloud.user.photo} alt="" referrerPolicy="no-referrer" />
          : <div className="avatar">{(cloud.user.name || cloud.user.email || '?').slice(0, 1).toUpperCase()}</div>}
        <div className="spacer" style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis' }}>{cloud.user.name || cloud.user.email}</div>
          <div className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{cloud.user.name ? cloud.user.email : ''}</div>
        </div>
      </div>
      <div className="row small">
        <span className="dot" style={{ background: st.color }} />
        <span style={{ color: st.color, fontWeight: 600 }}>{st.label}</span>
        {cloud.lastSync && cloud.status === 'synced' && (
          <span className="muted">· {new Date(cloud.lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
        )}
      </div>
      {cloud.status === 'error' && cloud.error && <p className="small" style={{ margin: 0, color: 'var(--danger)' }}>{cloud.error}</p>}
      {!cloud.user.verified && cloud.user.email && !cloud.user.photo && (
        <p className="small muted" style={{ margin: 0 }}>Confirme seu e-mail pelo link que enviamos para proteger a conta.</p>
      )}
      <div className="row wrap">
        <button className="btn sm" onClick={() => syncNow()}>Sincronizar agora</button>
        <button className="btn sm ghost" onClick={() => setLeaving(true)}>Sair</button>
      </div>
      {leaving && (
        <Modal title="Sair da conta" onClose={() => setLeaving(false)}>
          <div className="stack">
            <p style={{ margin: 0 }}>Seus dados continuam salvos na conta. O que fazer com a cópia deste aparelho?</p>
            <button className="btn block" onClick={async () => { await signOutCloud(false); setLeaving(false) }}>Sair e manter os dados aqui</button>
            <button className="btn block danger" onClick={async () => { await signOutCloud(true); setLeaving(false) }}>Sair e apagar os dados deste aparelho</button>
            <p className="small muted" style={{ margin: 0 }}>Use "apagar" em computadores compartilhados.</p>
          </div>
        </Modal>
      )}
    </div>
  )
}
