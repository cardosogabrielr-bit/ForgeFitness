/*
 * Google Analytics (via Firebase), com consentimento (LGPD):
 * - nada é carregado nem medido até a pessoa aceitar no aviso;
 * - sinais de publicidade ficam sempre negados (só estatísticas de uso do app);
 * - a escolha fica neste aparelho e pode ser mudada no Perfil.
 */
import type { Analytics } from 'firebase/analytics'
import { cloudConfigured, firebaseConfig } from './config'
import { firebaseApp } from './app'

export type Consent = 'granted' | 'denied' | null
const KEY = 'forge-analytics-consent'
const listeners = new Set<() => void>()

export function getConsent(): Consent {
  try { return (localStorage.getItem(KEY) as Consent) ?? null } catch { return 'denied' }
}
export function setConsent(c: 'granted' | 'denied') {
  try { localStorage.setItem(KEY, c) } catch { /* sem storage */ }
  listeners.forEach((l) => l())
  if (c === 'granted') void start()
  else void stop()
}
export const consentStore = { get: getConsent, subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } } }

const available = cloudConfigured && !!firebaseConfig.measurementId
let analytics: Promise<Analytics | null> | null = null

function start() {
  if (!available) return Promise.resolve(null)
  analytics ??= (async () => {
    const mod = await import('firebase/analytics')
    if (!(await mod.isSupported())) return null
    mod.setConsent({ analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' })
    const a = mod.getAnalytics(await firebaseApp())
    mod.setAnalyticsCollectionEnabled(a, true)
    return a
  })().catch(() => null)
  return analytics
}
async function stop() {
  if (!analytics) return
  const a = await analytics
  if (a) (await import('firebase/analytics')).setAnalyticsCollectionEnabled(a, false)
}

/** Registra um evento (não faz nada sem consentimento) */
export function track(name: string, params?: Record<string, string | number | boolean | undefined>) {
  if (getConsent() !== 'granted' || !available) return
  void start()?.then(async (a) => {
    if (!a) return
    const { logEvent } = await import('firebase/analytics')
    logEvent(a, name, params)
  })
}

/** Na abertura do app: só inicia se já houver consentimento */
export function initAnalytics() { if (getConsent() === 'granted') void start() }
export const analyticsAvailable = available
