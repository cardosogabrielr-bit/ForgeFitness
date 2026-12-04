/*
 * "Máquina ocupada? Trocar": sugere exercícios equivalentes ao atual.
 * Pontuação: mesmo grupo muscular (obrigatório) + mesma família de movimento + disponível na
 * academia do usuário + tier + já feito antes. A máquina ocupada nunca entra como alternativa.
 */
import type { Exercise, Profile } from './db'
import { machineOfExercise } from './components/machines'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Família de movimento, deduzida do padrão do catálogo ou do nome */
const FAMILIES: [string, RegExp][] = [
  ['hip-thrust', /pelvica|ponte|hip thrust|glute drive/],
  ['kickback', /coice|kickback|donkey/],
  ['abducao', /abdu|abertura|lateral banded|hidrante|fire hydrant/],
  ['aducao', /adutora|adu[cç]/],
  ['unilateral-perna', /bulgar|afundo|passada|lunge|step|caixote|subida|unilateral \/ agach/],
  ['agachamento', /agach|leg press|hack|pendulo|v-squat|belt squat|goblet/],
  ['dobradica', /terra|stiff|rdl|romeno|good morning|pull through|extensao lombar|hip hinge|dobradica|swing/],
  ['extensora', /extensora/],
  ['flexora', /flexora/],
  ['panturrilha', /panturrilha/],
  ['supino', /supino|flexao de braco|chest press|empurr/],
  ['crucifixo', /crucifixo|voador|peck|crossover|cross|fly/],
  ['desenvolvimento', /desenvolvimento|militar|shoulder press/],
  ['elevacao-lateral', /elevacao lateral/],
  ['posterior-ombro', /crucifixo inverso|face pull|posterior de ombro/],
  ['puxada', /puxada|pulldown|barra fixa|pull-?up|graviton/],
  ['remada', /remada|row|serrote|cavalinho/],
  ['rosca', /rosca|curl|flexao de cotovelo/],
  ['triceps', /triceps|testa|frances|mergulho|supino fechado|paralela/],
  ['abdomen', /abdominal|prancha|elevacao de pernas|russian|crunch/],
  ['cardio', /esteira|bike|bicicleta|eliptico|escada|remo|corda|burpee/],
]
export function familyOf(ex: Exercise): string | undefined {
  // "posterior de ombro" e "crucifixo inverso" precisam vir antes de "crucifixo"
  const text = norm(`${ex.name} ${ex.pattern ?? ''}`)
  if (/crucifixo inverso|face pull/.test(text)) return 'posterior-ombro'
  return FAMILIES.find(([, re]) => re.test(text))?.[0]
}

/** O exercício dá para fazer na academia do usuário? */
export function availableAt(ex: Exercise, p: Profile | null | undefined): boolean {
  if (!p) return true
  const m = machineOfExercise(ex)
  const mapped = !!(p.gymTourAt || p.gymMachines?.length)
  if (m && mapped && m.load !== 'peso corporal') return (p.gymMachines ?? []).includes(m.id)
  if (ex.equipment === 'Peso corporal') return true
  return p.equipment.length ? p.equipment.includes(ex.equipment) : true
}

export interface SwapOption { ex: Exercise; score: number; reasons: string[]; available: boolean }

const TIER_SCORE: Record<string, number> = { 'S+': 3, S: 2.5, A: 2, B: 1, C: 0.3, D: 0, F: -1 }

export function swapOptions(current: Exercise, all: Exercise[], profile: Profile | null | undefined, opts: {
  doneBefore: Set<string>; inSession: Set<string>
}): SwapOption[] {
  const fam = familyOf(current)
  const busy = machineOfExercise(current)
  return all
    .filter((e) => !e.hidden && e.id !== current.id && e.muscle === current.muscle)
    .filter((e) => { const m = machineOfExercise(e); return !(busy && m && m.id === busy.id && busy.load !== 'cabo') }) // mesma máquina = ocupada (cabos têm várias estações)
    .map((e) => {
      const reasons: string[] = []
      let score = 0
      const sameFam = !!fam && familyOf(e) === fam
      if (sameFam) { score += 4; reasons.push('mesmo movimento') }
      if (e.equipment === current.equipment) { score += 1; reasons.push(`também ${e.equipment.toLowerCase()}`) }
      if (e.tier) { score += TIER_SCORE[e.tier] ?? 0; if (['S+', 'S', 'A'].includes(e.tier)) reasons.push(`tier ${e.tier}`) }
      const available = availableAt(e, profile)
      if (available) { score += 2; if (profile?.gymTourAt || profile?.gymMachines?.length) reasons.push('na sua academia') }
      if (opts.doneBefore.has(e.id)) { score += 1; reasons.push('você já fez') }
      if (e.custom) { score += 0.5; reasons.push('seu exercício') }
      if (opts.inSession.has(e.id)) { score -= 3; reasons.push('já está neste treino') }
      return { ex: e, score, reasons, available }
    })
    .sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name, 'pt-BR'))
}
