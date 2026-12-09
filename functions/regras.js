// Regras do plano grátis (puras, testáveis)
export const CICLO_MS = 15 * 24 * 3600 * 1000 // 15 dias
export const VIDEOS_FICHA = 5 // 1ª ficha do ciclo
export const VIDEOS_NOVA_VERSAO = 2 // cada nova versão no mesmo ciclo
export const MAX_FICHAS_CICLO = 4
export const MAX_VIDEOS_CICLO = 5 + 2 * 3

/** Estado do ciclo; reinicia quando passa de 15 dias */
export function cicloAtual(s, agora) {
  if (!s || !s.inicio || agora - s.inicio >= CICLO_MS) return { inicio: agora, videos: 0, fichas: 0, novo: true }
  return { inicio: s.inicio, videos: s.videos ?? 0, fichas: s.fichas ?? 0, novo: false }
}

export const custoProxima = (c) => (c.fichas === 0 ? VIDEOS_FICHA : VIDEOS_NOVA_VERSAO)

export function resumo(c) {
  const custo = custoProxima(c)
  return {
    videos: c.videos, fichas: c.fichas, custo,
    faltam: Math.max(0, custo - c.videos),
    podeGerar: c.videos >= custo && c.fichas < MAX_FICHAS_CICLO,
    limite: c.fichas >= MAX_FICHAS_CICLO,
    // ciclo só "conta" depois do 1º vídeo
    terminaEm: c.novo ? null : c.inicio + CICLO_MS,
  }
}
