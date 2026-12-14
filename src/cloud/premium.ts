import { useSyncExternalStore } from 'react'
import { FREE_API } from '../ai'

/** Venda do Premium visível no app (desligada até a conta do Mercado Pago estar configurada) */
export const PREMIUM_SALES = false

export interface PremiumState { ativo: boolean; ate: number; plano: 'mensal' | 'anual' | 'cortesia' | null; status: string | null; cortesia?: boolean; admin?: boolean; precos: { mensal: number; anual: number } }

const KEY = 'forge-premium'
let cache: PremiumState | null = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null } })()
const subs = new Set<() => void>()
const set = (s: PremiumState | null) => {
  cache = s
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY) } catch { /* sem storage */ }
  subs.forEach((f) => f())
}

/** Premium ativo agora (usa o último estado conhecido; vale offline até a data de validade) */
export const isPremium = () => !!cache?.ativo && cache.ate > Date.now()
export function usePremium() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => cache)
}

async function call(path: string, body?: object) {
  const { idToken } = await import('./sync')
  const token = await idToken()
  if (!token) throw new Error('Entre na sua conta (Perfil) para assinar o Premium.')
  let r: Response
  try {
    r = await fetch(FREE_API + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  } catch { throw new Error('Sem conexão com o servidor do FORGE.') }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erro ?? `Erro ${r.status}`)
  return j
}

export async function refreshPremium() { const s = await call('/premium'); set(s); return s as PremiumState }
export async function verifyPremium() { const s = await call('/premium/verificar', {}); set(s); return s as PremiumState }
export async function cancelPremium() { const s = await call('/premium/cancelar', {}); set(s); return s as PremiumState }
export async function subscribe(plano: 'mensal' | 'anual', email: string) {
  const { url } = await call('/premium/assinar', { plano, email })
  location.href = url
}
export const clearPremium = () => set(null)

/* ---------- Admin ---------- */
export interface Cortesia { uid: string; email: string; nome: string | null; ate: number; semPrazo: boolean; concedido: number; ativo: boolean }
export const adminList = async (): Promise<Cortesia[]> => (await call('/admin/premium')).lista
export const adminGrant = (email: string, dias: number | null) => call('/admin/premium', { email, dias })
export const adminRevoke = (email: string) => call('/admin/premium', { email, acao: 'tirar' })

export type Conta = [string, number][]
export interface AdminStats {
  cadastrados: number; novos: Record<'d1' | 'd7' | 'd30', number>; acessaram: Record<'d1' | 'd7' | 'd30', number>; treinaram: Record<'d1' | 'd7' | 'd30', number>
  treinos: { d7: number; d30: number; total: number; forge30: number }
  provedores: Conta; objetivos: Conta; sexo: Conta; nivel: Conta; idade: Conta; local: Conta; diasSemana: Conta
  ultimos: { uid: string; email: string | null; nome: string | null; provedor: string; criado: number; ultimoAcesso: number; treinos: number; objetivo: string | null }[]
  ranking: number; cortesias: number; ia30: number; geradoEm: number
}
export const adminStats = (): Promise<AdminStats> => call('/admin/stats')
