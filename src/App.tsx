import { lazy, Suspense } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Icon, RestTimerProvider } from './ui'
import Home from './pages/Home'
import Plans from './pages/Plans'
import PlanEditor from './pages/PlanEditor'
import Library from './pages/Library'
import SessionPage from './pages/Session'

function Nav() {
  const loc = useLocation()
  if (loc.pathname.startsWith('/sessao/')) return null
  return (
    <nav className="nav">
      <div className="brand"><img src="./favicon.svg" alt="" /> FORGE</div>
      <NavLink to="/" end><Icon.dumbbell /> Treinar</NavLink>
      <NavLink to="/fichas"><Icon.list /> Fichas</NavLink>
      <NavLink to="/exercicios"><Icon.book /> Exercícios</NavLink>
      <NavLink to="/progresso"><Icon.chart /> Progresso</NavLink>
    </nav>
  )
}

const Progress = lazy(() => import('./pages/Progress'))
const AiBuilder = lazy(() => import('./pages/AiBuilder'))

export default function App() {
  return (
    <HashRouter>
      <RestTimerProvider>
        <div className="app">
          <Nav />
          <main className="main">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/fichas" element={<Plans />} />
              <Route path="/fichas/ia" element={<Suspense fallback={null}><AiBuilder /></Suspense>} />
              <Route path="/fichas/:id" element={<PlanEditor />} />
              <Route path="/exercicios" element={<Library />} />
              <Route path="/sessao/:id" element={<SessionPage />} />
              <Route path="/progresso" element={<Suspense fallback={null}><Progress /></Suspense>} />
            </Routes>
          </main>
        </div>
      </RestTimerProvider>
    </HashRouter>
  )
}
