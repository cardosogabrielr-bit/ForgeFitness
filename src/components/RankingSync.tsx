import { useEffect } from 'react'
import { useGame, useProfile } from '../hooks'
import { useCloud } from './account'
import { pushRanking } from '../cloud/ranking'

/** Mantém o placar do ranking atualizado depois de cada treino (só para quem participa) */
export function RankingSync() {
  const cloud = useCloud()
  const profile = useProfile()
  const game = useGame()
  const name = profile?.rankingOn ? profile.rankingName : undefined
  const key = game ? `${game.xp}|${game.vigXp}|${game.done.length}` : ''
  useEffect(() => {
    if (!cloud.user || !name || !game) return
    const t = setTimeout(() => { pushRanking(name, game).catch(() => undefined) }, 4000)
    return () => clearTimeout(t)
  }, [cloud.user?.uid, name, key]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
