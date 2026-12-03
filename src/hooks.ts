import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_PROFILE, type Profile } from './db'
import { evaluate } from './gamification'

/** Perfil ao vivo. undefined = carregando; null = ainda não existe */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => {
    const r = await db.meta.get('profile')
    return r ? { ...DEFAULT_PROFILE, ...(r.value as Profile) } : null
  }, [])
}

export function useGame() {
  const profile = useProfile()
  const sessions = useLiveQuery(() => db.sessions.toArray(), [])
  const goal = profile?.daysPerWeek ?? DEFAULT_PROFILE.daysPerWeek
  return useMemo(() => (sessions ? { ...evaluate(sessions, goal), goal, sessions } : null), [sessions, goal])
}

/** Marca de sessão: o onboarding acabou de ser concluído (evita voltar para ele antes do banco confirmar o perfil) */
export const onboarding = { done: false }
