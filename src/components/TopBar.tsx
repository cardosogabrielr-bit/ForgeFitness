import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useGame, useProfile } from '../hooks'
import { useCloud } from './account'
import { useFreeAi } from './FreeAi'
import { Ico, Modal , Icon } from '../ui'

/* ---------- Mensagens (caixa de entrada local) ---------- */

interface Msg { id: string; icon: string; title: string; text: string; to?: string; highlight?: boolean }

// Novidades do app (ids fixos: cada uma aparece como nova uma vez)
const NEWS: Msg[] = [
  { id: 'news-cardio', icon: 'run', title: 'Cardio por tempo e intensidade', text: 'Esteira, bike e cia. agora têm intervalos com cronômetro e voz no treino guiado.', to: '/fichas' },
  { id: 'news-onboarding', icon: 'health', title: 'Lesões, dores e objetivos', text: 'Conte no Perfil o que incomoda: a IA evita os movimentos que pioram.', to: '/perfil' },
  { id: 'news-recomendados', icon: 'cart', title: 'Recomendados', text: 'Acessórios, suplementos e itens de cardio que ajudam no seu treino.', to: '/recomendados' },
  { id: 'news-ranking', icon: 'trophy', title: 'Ranking de usuários', text: 'Compare seu nível total, Força, Fôlego e o XP da semana. Participe com um apelido.', to: '/ranking' },
  { id: 'news-niveis', icon: 'swords', title: 'Níveis 1 a 99', text: 'A evolução agora segue a curva clássica do RuneScape. Rumo ao 99!', to: '/evolucao' },
]

const SEEN_KEY = 'forge-inbox-seen'
const seenStore = (() => {
  const subs = new Set<() => void>()
  let cache = localStorage.getItem(SEEN_KEY) ?? '[]'
  return {
    get: () => cache,
    subscribe: (f: () => void) => { subs.add(f); return () => subs.delete(f) },
    add: (ids: string[]) => {
      const set = new Set<string>(JSON.parse(cache)); ids.forEach((i) => set.add(i))
      cache = JSON.stringify([...set].slice(-200)); localStorage.setItem(SEEN_KEY, cache); subs.forEach((f) => f())
    },
  }
})()

function useInbox() {
  const game = useGame()
  const { st } = useFreeAi()
  const seen = new Set<string>(JSON.parse(useSyncExternalStore(seenStore.subscribe, seenStore.get)))
  const msgs = useMemo(() => {
    const out: Msg[] = []
    if (st && !st.admin) {
      if (st.gratis) out.push({ id: 'ia-gratis', icon: 'gift', title: 'Sua 1ª ficha com IA é grátis', text: 'Monte agora, sem vídeos.', to: '/fichas/ia', highlight: true })
      else if (st.podeGerar) out.push({ id: `ia-liberada-${st.terminaEm ?? 0}-${st.fichas}`, icon: 'check', title: 'Próxima ficha com IA liberada', text: 'Você completou os vídeos. Toque para montar.', to: '/fichas/ia', highlight: true })
    }
    if (game) {
      const falta = game.goal - game.week.thisWeekCount
      const semana = new Date(); semana.setHours(0, 0, 0, 0); semana.setDate(semana.getDate() - semana.getDay())
      if (falta > 0) out.push({ id: `meta-${semana.getTime()}-${game.week.thisWeekCount}`, icon: 'target', title: `Faltam ${falta} treino(s) para a meta da semana`, text: `${game.week.thisWeekCount} de ${game.goal} feitos.`, to: '/' })
      else out.push({ id: `meta-ok-${semana.getTime()}`, icon: 'fire', title: 'Meta da semana batida!', text: `${game.week.thisWeekCount} treinos. Mantenha a sequência.`, to: '/evolucao' })
    }
    return [...out, ...NEWS]
  }, [st, game])
  return { msgs, unread: msgs.filter((m) => !seen.has(m.id)), seen }
}

/* ---------- Barra superior ---------- */

const TITLES: Record<string, string> = { '/fichas': 'Fichas', '/exercicios': 'Exercícios', '/evolucao': 'Evolução', '/perfil': 'Perfil' }
const TAB_PATHS = ['/', '/fichas', '/exercicios', '/evolucao', '/perfil']
export const hasTopBar = (path: string) => TAB_PATHS.includes(path)

function greeting(name?: string) {
  const h = new Date().getHours()
  const g = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  return `${g}${name ? `, ${name.split(' ')[0]}` : ''}`
}

export function TopBar() {
  const loc = useLocation()
  const nav = useNavigate()
  const profile = useProfile()
  const cloud = useCloud()
  const { msgs, unread, seen } = useInbox()
  const [open, setOpen] = useState(false)
  const show = hasTopBar(loc.pathname)
  useEffect(() => { document.documentElement.classList.toggle('with-topbar', show) }, [show])
  if (!show) return null

  const title = loc.pathname === '/' ? greeting(profile?.name) : TITLES[loc.pathname]
  const pill = unread.find((m) => m.highlight)
  const initial = (profile?.name || cloud.user?.name || '?').trim().charAt(0).toUpperCase()

  return (
    <header className="topbar">
      <div className="topbar-row">
        <h1 className="topbar-title">{title}</h1>
        <button className="topbar-btn" aria-label={`Mensagens${unread.length ? ` (${unread.length} novas)` : ''}`} onClick={() => setOpen(true)}>
          <Icon.bell />{unread.length > 0 && <span className="topbar-dot" />}
        </button>
        <button className="topbar-btn avatar-btn" aria-label="Perfil" onClick={() => nav('/perfil')}>
          {cloud.user?.photo ? <img src={cloud.user.photo} alt="" referrerPolicy="no-referrer" /> : initial}
        </button>
      </div>
      {pill && (
        <button className="topbar-pill" onClick={() => { seenStore.add([pill.id]); if (pill.to) nav(pill.to) }}>
          <Ico n={pill.icon} /><span className="spacer">{pill.title}</span><span aria-hidden>›</span>
        </button>
      )}
      {open && (
        <Modal title="Mensagens" onClose={() => { seenStore.add(msgs.map((m) => m.id)); setOpen(false) }}>
          <div className="list">
            {msgs.map((m) => (
              <button key={m.id} className="list-item pick inbox-item" onClick={() => { seenStore.add(msgs.map((x) => x.id)); setOpen(false); if (m.to) nav(m.to) }}>
                <Ico n={m.icon} />
                <div className="spacer" style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 700 }}>{m.title}{!seen.has(m.id) && <span className="new-tag">novo</span>}</div>
                  <div className="small muted">{m.text}</div>
                </div>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </header>
  )
}
