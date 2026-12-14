/* Página de recomendações (links de afiliado).
   Preencha AMAZON_TAG com o seu ID de Associado (ex.: 'forge0a-20') e, se quiser,
   o link de afiliado do Mercado Livre / Shopee de cada produto em `links`. */

export const AMAZON_TAG = '' // ID de Associado Amazon (vazio = link normal, sem comissão)

export type Store = 'amazon' | 'ml' | 'shopee'
export interface Rec {
  id: string
  cat: string
  emoji: string
  title: string
  why: string
  /** termo de busca usado quando não há link específico */
  query: string
  /** links de afiliado específicos (gerados no painel de cada programa) */
  links?: Partial<Record<Store, string>>
  /** objetivos/condições em que aparece primeiro */
  tags?: string[]
}

export const CATS = ['Acessórios de treino', 'Suplementos', 'Cardio', 'Recuperação', 'Dia a dia'] as const

export const RECS: Rec[] = [
  { id: 'luva', cat: 'Acessórios de treino', emoji: '🧤', title: 'Luva de musculação', why: 'Protege a palma em puxadas e remadas e evita calos.', query: 'luva musculação academia' },
  { id: 'strap', cat: 'Acessórios de treino', emoji: '🪢', title: 'Strap (fita de pegada)', why: 'Segura a carga quando a pegada cansa antes das costas no terra e na remada.', query: 'strap musculação levantamento terra', tags: ['Hipertrofia', 'Força'] },
  { id: 'cinto', cat: 'Acessórios de treino', emoji: '🥋', title: 'Cinto de levantamento', why: 'Mais estabilidade no tronco em agachamento e terra pesados.', query: 'cinto musculação levantamento peso', tags: ['Força'] },
  { id: 'munhequeira', cat: 'Acessórios de treino', emoji: '🩹', title: 'Munhequeira', why: 'Firmeza no punho em supino e desenvolvimento.', query: 'munhequeira academia supino' },
  { id: 'joelheira', cat: 'Acessórios de treino', emoji: '🦵', title: 'Joelheira de compressão', why: 'Aquece e dá firmeza ao joelho em agachamentos.', query: 'joelheira compressão neoprene agachamento', tags: ['joelho'] },
  { id: 'miniband', cat: 'Acessórios de treino', emoji: '🟠', title: 'Mini band elástica', why: 'Ativação de glúteos e aquecimento em qualquer lugar.', query: 'mini band elástico kit', tags: ['Emagrecimento', 'Glúteos'] },
  { id: 'whey', cat: 'Suplementos', emoji: '🥤', title: 'Whey protein', why: 'Ajuda a bater a meta diária de proteína com praticidade.', query: 'whey protein concentrado', tags: ['Hipertrofia'] },
  { id: 'creatina', cat: 'Suplementos', emoji: '⚡', title: 'Creatina monohidratada', why: 'Um dos suplementos mais estudados para força e desempenho.', query: 'creatina monohidratada pura', tags: ['Hipertrofia', 'Força'] },
  { id: 'coqueteleira', cat: 'Suplementos', emoji: '🧋', title: 'Coqueteleira', why: 'Para levar o shake na mochila sem vazar.', query: 'coqueteleira academia' },
  { id: 'monitor', cat: 'Cardio', emoji: '⌚', title: 'Relógio / monitor cardíaco', why: 'Controle a intensidade dos seus intervalados pela frequência cardíaca.', query: 'smartwatch monitor cardíaco esporte', tags: ['Emagrecimento', 'Condicionamento', 'Cardio'] },
  { id: 'corda', cat: 'Cardio', emoji: '🪢', title: 'Corda de pular', why: 'Cardio intenso em 10 minutos, em casa ou no aquecimento.', query: 'corda de pular rolamento', tags: ['Emagrecimento', 'Condicionamento'] },
  { id: 'tenis', cat: 'Cardio', emoji: '👟', title: 'Tênis de treino', why: 'Solado firme para musculação e amortecido para a esteira.', query: 'tênis treino academia', tags: ['Cardio'] },
  { id: 'rolo', cat: 'Recuperação', emoji: '🧻', title: 'Rolo de liberação miofascial', why: 'Solta a musculatura depois do treino e no dia seguinte.', query: 'rolo liberação miofascial foam roller', tags: ['mobilidade'] },
  { id: 'bola', cat: 'Recuperação', emoji: '🎾', title: 'Bola de massagem', why: 'Pontos de tensão em glúteo, ombro e sola do pé.', query: 'bola massagem liberação miofascial', tags: ['mobilidade', 'ombro'] },
  { id: 'garrafa', cat: 'Dia a dia', emoji: '🧊', title: 'Garrafa térmica', why: 'Água gelada o treino todo.', query: 'garrafa térmica academia 1 litro' },
  { id: 'toalha', cat: 'Dia a dia', emoji: '🏳️', title: 'Toalha de microfibra', why: 'Leve, seca rápido e muitas academias exigem.', query: 'toalha microfibra academia' },
  { id: 'mochila', cat: 'Dia a dia', emoji: '🎒', title: 'Mochila com compartimento de tênis', why: 'Separa o tênis e a roupa suada do resto.', query: 'mochila academia compartimento tênis' },
]

const STORE_LABEL: Record<Store, string> = { amazon: 'Amazon', ml: 'Mercado Livre', shopee: 'Shopee' }
export const storeLabel = (s: Store) => STORE_LABEL[s]

/** Links do produto: os de afiliado configurados; se não houver nenhum, busca na Amazon (com o ID, se houver) */
export function linksOf(r: Rec): { store: Store; url: string; affiliate: boolean }[] {
  const out: { store: Store; url: string; affiliate: boolean }[] = []
  const q = encodeURIComponent(r.query)
  if (r.links?.amazon) out.push({ store: 'amazon', url: r.links.amazon, affiliate: true })
  else out.push({ store: 'amazon', url: `https://www.amazon.com.br/s?k=${q}${AMAZON_TAG ? `&tag=${AMAZON_TAG}` : ''}`, affiliate: !!AMAZON_TAG })
  if (r.links?.ml) out.push({ store: 'ml', url: r.links.ml, affiliate: true })
  if (r.links?.shopee) out.push({ store: 'shopee', url: r.links.shopee, affiliate: true })
  return out
}
