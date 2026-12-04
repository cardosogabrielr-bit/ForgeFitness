import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { syncCatalog } from './db'

syncCatalog().catch((e) => console.error('Falha ao sincronizar catálogo', e))
import('./cloud/analytics').then((m) => m.initAnalytics()).catch(() => undefined)
import('./cloud/sync').then((m) => m.initCloud()).catch((e) => console.error('Falha ao iniciar a nuvem', e))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
