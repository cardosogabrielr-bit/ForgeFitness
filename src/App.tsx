import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Icon, RestTimerProvider } from './ui'
import { onboarding, useProfile } from './hooks'
import { AdBanner } from './ads'
import { ConsentBanner } from './components/ConsentBanner'
import { MovedBanner } from './components/MovedBanner'
import { RankingSync } from './components/RankingSync'
import { TopBar } from './components/TopBar'
import { track } from './cloud/analytics'
import Home from './pages/Home'
import Plans from './pages/Plans'
import PlanEditor from './pages/PlanEditor'
import Library from './pages/Library'
import SessionPage from './pages/Session'
import Onboarding from './pages/Onboarding'

/** Depois de uma atualização, o pedaço antigo da tela pode não existir mais: recarrega uma vez */
function lazyRetry<T extends { default: React.ComponentType }>(load: () => Promise<T>) {
  return lazy(() => load().then((m) => { sessionStorage.removeItem('forge-chunk-reload'); return m }).catch((err) => {
    if (!sessionStorage.getItem('forge-chunk-reload')) {
      sessionStorage.setItem('forge-chunk-reload', '1')
      location.reload()
      return new Promise<T>(() => {})
    }
    throw err
  }))
}
const Journey = lazyRetry(() => import('./pages/Journey'))
const Profile = lazyRetry(() => import('./pages/Profile'))
const Ranking = lazyRetry(() => import('./pages/Ranking'))
const Premium = lazyRetry(() => import('./pages/Premium'))
const Recommendations = lazyRetry(() => import('./pages/Recommendations'))
const Admin = lazyRetry(() => import('./pages/Admin'))
const AiBuilder = lazyRetry(() => import('./pages/AiBuilder'))
const ForgeSetup = lazyRetry(() => import('./forge/ForgeSetup'))
const ForgeRun = lazyRetry(() => import('./forge/ForgeRun'))
const GuidedRun = lazyRetry(() => import('./pages/GuidedRun'))
const GymTour = lazyRetry(() => import('./pages/GymTour'))
const L = ({ children }: { children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>

const hideNav = (path: string) => path.startsWith('/sessao/') || path.startsWith('/forge/') || path.startsWith('/treino/') || path.startsWith('/academia/') || path === '/bem-vindo'

function Ads() {
  const loc = useLocation()
  // Banner nas telas com abas e também no treino guiado/lista; nunca no modo FORGE nem no onboarding
  return <AdBanner visible={!hideNav(loc.pathname) || /^\/(treino|sessao)\//.test(loc.pathname)} />
}

/** Tela atual para o Analytics (sem IDs: /sessao/abc → /sessao/:id) */
function ScreenTracker() {
  const loc = useLocation()
  useEffect(() => {
    const screen = loc.pathname.replace(/\/[0-9a-f-]{8,}|\/[A-Za-z0-9_-]{16,}/g, '/:id') || '/'
    track('screen_view', { firebase_screen: screen, firebase_screen_class: screen.split('/')[1] || 'inicio' })
  }, [loc.pathname])
  return null
}

function Consent() {
  const loc = useLocation()
  return hideNav(loc.pathname) ? null : <ConsentBanner />
}

function Nav() {
  const loc = useLocation()
  if (hideNav(loc.pathname)) return null
  return (
    <nav className="nav">
      <div className="brand"><img src="./favicon.svg" alt="" /> FORGE</div>
      <NavLink to="/" end><Icon.dumbbell /> Treinar</NavLink>
      <NavLink to="/fichas"><Icon.list /> Fichas</NavLink>
      <NavLink to="/exercicios"><Icon.book /> Exercícios</NavLink>
      <NavLink to="/evolucao"><Icon.chart /> Evolução</NavLink>
      <NavLink to="/perfil"><Icon.user /> Perfil</NavLink>
    </nav>
  )
}

/** Primeira abertura: manda para o onboarding */
function Gate({ children }: { children: ReactNode }) {
  const profile = useProfile()
  const loc = useLocation()
  if (profile === undefined) return null
  if (!profile?.onboardedAt && !onboarding.done && loc.pathname !== '/bem-vindo') return <Navigate to="/bem-vindo" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <HashRouter>
      <RestTimerProvider>
        <div className="app">
          <Nav />
          <Ads />
          <ScreenTracker />
          <MovedBanner />
          <Consent />
          <main className="main">
            <TopBar />
            <RankingSync />
            <Gate>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/bem-vindo" element={<Onboarding />} />
                <Route path="/fichas" element={<Plans />} />
                <Route path="/fichas/ia" element={<L><AiBuilder /></L>} />
                <Route path="/fichas/:id" element={<PlanEditor />} />
                <Route path="/exercicios" element={<Library />} />
                <Route path="/sessao/:id" element={<SessionPage />} />
                <Route path="/academia/passeio" element={<L><GymTour /></L>} />
                <Route path="/treino/:id" element={<L><GuidedRun /></L>} />
                <Route path="/forge/sessao/:id" element={<L><ForgeRun /></L>} />
                <Route path="/forge/:planId/:workoutId" element={<L><ForgeSetup /></L>} />
                <Route path="/evolucao" element={<L><Journey /></L>} />
                <Route path="/progresso" element={<Navigate to="/evolucao" replace />} />
                <Route path="/perfil" element={<L><Profile /></L>} />
                <Route path="/ranking" element={<L><Ranking /></L>} />
                <Route path="/premium" element={<L><Premium /></L>} />
                <Route path="/recomendados" element={<L><Recommendations /></L>} />
                <Route path="/admin" element={<L><Admin /></L>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Gate>
          </main>
        </div>
      </RestTimerProvider>
    </HashRouter>
  )
}
