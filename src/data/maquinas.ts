/*
 * Catálogo de máquinas populares de academia.
 * - load: como a carga funciona (ajuda a registrar o peso certo)
 * - adjustments: ajustes que o usuário costuma regular (salvos por exercício)
 * - movements: movimentos comuns; `ids` aponta para exercícios da biblioteca (o primeiro existente é usado)
 */
import type { Muscle } from '../db'

export type LoadType = 'placas' | 'anilhas' | 'cabo' | 'assistida' | 'guiada' | 'cardio' | 'peso corporal'

export interface MachineMovement { name: string; muscle: Muscle; ids?: string[] }
export interface Machine {
  id: string
  name: string
  aka?: string[]
  icon: string
  category: 'Pernas' | 'Glúteos' | 'Peito' | 'Costas' | 'Ombros' | 'Braços' | 'Core' | 'Multiestação' | 'Cardio'
  load: LoadType
  adjustments: string[]
  movements: MachineMovement[]
  tip?: string
}

export const LOAD_LABEL: Record<LoadType, string> = {
  placas: 'Placas (pino seletor)',
  anilhas: 'Carregada com anilhas',
  cabo: 'Cabo / polia',
  assistida: 'Assistida (contrapeso)',
  guiada: 'Barra guiada',
  cardio: 'Cardio',
  'peso corporal': 'Peso corporal',
}

export const LOAD_HINT: Partial<Record<LoadType, string>> = {
  anilhas: 'Registre só as anilhas ou some o peso do carrinho, mas mantenha sempre o mesmo padrão.',
  cabo: 'Polias duplas (2:1) deixam a carga real menor que a da pilha. O importante é comparar sempre na mesma máquina.',
  assistida: 'Aqui, mais peso = mais ajuda. Para evoluir, a carga deve DIMINUIR.',
  guiada: 'Algumas barras guiadas têm contrapeso; anote se a sua tem.',
}

export const MACHINES: Machine[] = [
  // ---------- Pernas ----------
  { id: 'leg-press-45', name: 'Leg press 45°', icon: '🦵', category: 'Pernas', load: 'anilhas',
    adjustments: ['Encosto', 'Posição dos pés', 'Trava de segurança'],
    movements: [
      { name: 'Leg press 45°', muscle: 'Quadríceps', ids: ['EX-055', 'leg-press'] },
      { name: 'Leg press pés altos (glúteo/posterior)', muscle: 'Glúteos' },
      { name: 'Leg press unilateral', muscle: 'Quadríceps' },
      { name: 'Panturrilha no leg press', muscle: 'Panturrilha', ids: ['panturrilha-leg'] },
    ] },
  { id: 'leg-press-horizontal', name: 'Leg press horizontal', aka: ['leg sentado'], icon: '🦵', category: 'Pernas', load: 'placas',
    adjustments: ['Distância do encosto', 'Posição dos pés'],
    movements: [{ name: 'Leg press horizontal', muscle: 'Quadríceps' }, { name: 'Panturrilha no leg horizontal', muscle: 'Panturrilha' }] },
  { id: 'hack', name: 'Hack machine', aka: ['hack squat'], icon: '🦵', category: 'Pernas', load: 'anilhas',
    adjustments: ['Posição dos pés', 'Trava de segurança'],
    movements: [{ name: 'Agachamento hack', muscle: 'Quadríceps', ids: ['EX-048', 'hack'] }, { name: 'Hack invertido (glúteo)', muscle: 'Glúteos' }] },
  { id: 'pendulo', name: 'Agachamento pêndulo', aka: ['pendulum squat'], icon: '🦵', category: 'Pernas', load: 'anilhas',
    adjustments: ['Altura do ombro', 'Posição dos pés'],
    movements: [{ name: 'Agachamento pêndulo', muscle: 'Quadríceps' }] },
  { id: 'v-squat', name: 'V-squat / belt squat', icon: '🦵', category: 'Pernas', load: 'anilhas',
    adjustments: ['Altura do apoio', 'Posição dos pés'],
    movements: [{ name: 'Agachamento V-squat', muscle: 'Quadríceps' }, { name: 'Agachamento com cinto (belt squat)', muscle: 'Quadríceps' }] },
  { id: 'smith', name: 'Smith (barra guiada)', icon: '🏋️', category: 'Multiestação', load: 'guiada',
    adjustments: ['Altura dos ganchos', 'Altura das travas', 'Banco (inclinação)'],
    movements: [
      { name: 'Agachamento no Smith', muscle: 'Quadríceps', ids: ['EX-010', 'agachamento-smith'] },
      { name: 'Afundo no Smith', muscle: 'Glúteos', ids: ['EX-011'] },
      { name: 'Afundo no Smith com pé elevado', muscle: 'Glúteos', ids: ['EX-002'] },
      { name: 'Supino reto no Smith', muscle: 'Peito' },
      { name: 'Supino inclinado no Smith', muscle: 'Peito' },
      { name: 'Desenvolvimento no Smith', muscle: 'Ombros' },
      { name: 'Remada no Smith', muscle: 'Costas' },
      { name: 'Elevação pélvica no Smith', muscle: 'Glúteos' },
      { name: 'Panturrilha no Smith', muscle: 'Panturrilha' },
    ] },
  { id: 'extensora', name: 'Cadeira extensora', icon: '🪑', category: 'Pernas', load: 'placas',
    adjustments: ['Encosto', 'Rolo da canela', 'Amplitude (início)'],
    movements: [{ name: 'Cadeira extensora', muscle: 'Quadríceps', ids: ['EX-056', 'cadeira-extensora'] }, { name: 'Extensora unilateral', muscle: 'Quadríceps' }] },
  { id: 'flexora-sentada', name: 'Cadeira flexora', icon: '🪑', category: 'Pernas', load: 'placas',
    adjustments: ['Encosto', 'Rolo do tornozelo', 'Trava da coxa', 'Amplitude (início)'],
    movements: [{ name: 'Cadeira flexora', muscle: 'Posterior', ids: ['EX-165', 'cadeira-flexora'] }, { name: 'Flexora sentada unilateral', muscle: 'Posterior' }] },
  { id: 'flexora-deitada', name: 'Mesa flexora', icon: '🛏️', category: 'Pernas', load: 'placas',
    adjustments: ['Rolo do tornozelo', 'Amplitude (início)'],
    movements: [{ name: 'Mesa flexora', muscle: 'Posterior', ids: ['mesa-flexora'] }] },
  { id: 'flexora-em-pe', name: 'Flexora em pé', icon: '🦵', category: 'Pernas', load: 'placas',
    adjustments: ['Altura do apoio', 'Rolo do tornozelo'],
    movements: [{ name: 'Flexora em pé unilateral', muscle: 'Posterior' }] },
  { id: 'adutora-abdutora', name: 'Cadeira adutora / abdutora', icon: '🪑', category: 'Glúteos', load: 'placas',
    adjustments: ['Abertura inicial', 'Encosto'],
    movements: [
      { name: 'Cadeira abdutora', muscle: 'Glúteos', ids: ['EX-003', 'abdutora'] },
      { name: 'Cadeira adutora', muscle: 'Quadríceps' },
    ], tip: 'Na abdutora, inclinar o tronco à frente aumenta o trabalho do glúteo.' },
  { id: 'glute-drive', name: 'Máquina de elevação pélvica', aka: ['glute drive', 'hip thrust máquina'], icon: '🍑', category: 'Glúteos', load: 'anilhas',
    adjustments: ['Altura do banco', 'Cinto'],
    movements: [{ name: 'Elevação pélvica na máquina', muscle: 'Glúteos', ids: ['EX-005'] }] },
  { id: 'gluteo-maquina', name: 'Máquina de glúteo (coice)', aka: ['glute kickback'], icon: '🍑', category: 'Glúteos', load: 'placas',
    adjustments: ['Altura do apoio do peito', 'Posição da plataforma'],
    movements: [{ name: 'Coice na máquina', muscle: 'Glúteos', ids: ['EX-013'] }] },
  { id: 'panturrilha-pe', name: 'Panturrilha em pé (máquina)', icon: '🦶', category: 'Pernas', load: 'placas',
    adjustments: ['Altura dos ombros'],
    movements: [{ name: 'Panturrilha em pé', muscle: 'Panturrilha', ids: ['EX-166', 'panturrilha-pe'] }] },
  { id: 'panturrilha-sentado', name: 'Panturrilha sentado (sóleo)', icon: '🦶', category: 'Pernas', load: 'anilhas',
    adjustments: ['Altura do apoio da coxa'],
    movements: [{ name: 'Panturrilha sentado', muscle: 'Panturrilha', ids: ['panturrilha-sentado'] }] },
  { id: 'banco-45', name: 'Banco romano 45°', aka: ['hiperextensão'], icon: '📐', category: 'Glúteos', load: 'peso corporal',
    adjustments: ['Altura do apoio do quadril'],
    movements: [{ name: 'Extensão lombar a 45°', muscle: 'Glúteos', ids: ['EX-004'] }] },

  // ---------- Peito ----------
  { id: 'supino-articulado', name: 'Supino articulado', aka: ['hammer', 'chest press'], icon: '💪', category: 'Peito', load: 'anilhas',
    adjustments: ['Altura do banco', 'Pegada (aberta/neutra)'],
    movements: [{ name: 'Supino reto articulado', muscle: 'Peito', ids: ['EX-109', 'supino-maquina'] }, { name: 'Supino inclinado articulado', muscle: 'Peito' }, { name: 'Supino declinado articulado', muscle: 'Peito' }] },
  { id: 'chest-press', name: 'Supino máquina (placas)', icon: '💪', category: 'Peito', load: 'placas',
    adjustments: ['Altura do banco', 'Posição inicial das alças'],
    movements: [{ name: 'Supino sentado na máquina', muscle: 'Peito', ids: ['EX-109', 'supino-maquina'] }] },
  { id: 'peck-deck', name: 'Peck deck / voador', aka: ['fly machine'], icon: '🦋', category: 'Peito', load: 'placas',
    adjustments: ['Altura do banco', 'Abertura dos braços'],
    movements: [{ name: 'Crucifixo no voador', muscle: 'Peito', ids: ['EX-121', 'peck-deck'] }, { name: 'Crucifixo inverso no voador', muscle: 'Ombros', ids: ['EX-176', 'EX-071', 'crucifixo-inverso'] }] },

  // ---------- Costas ----------
  { id: 'puxador', name: 'Puxador (pulley alto)', aka: ['lat pulldown', 'pulley'], icon: '🔽', category: 'Costas', load: 'cabo',
    adjustments: ['Altura do rolo da coxa', 'Pegador (barra/triângulo/corda)'],
    movements: [
      { name: 'Puxada frontal', muscle: 'Costas', ids: ['EX-136', 'puxada-frente'] },
      { name: 'Puxada com triângulo', muscle: 'Costas', ids: ['EX-137', 'EX-174', 'puxada-triangulo'] },
      { name: 'Puxada supinada', muscle: 'Costas' },
      { name: 'Pulldown braços estendidos', muscle: 'Costas', ids: ['EX-149', 'EX-162', 'pulldown'] },
    ] },
  { id: 'remada-baixa', name: 'Remada baixa (polia)', aka: ['seated row'], icon: '🚣', category: 'Costas', load: 'cabo',
    adjustments: ['Apoio dos pés', 'Pegador'],
    movements: [{ name: 'Remada baixa', muscle: 'Costas', ids: ['EX-140', 'EX-141', 'EX-175', 'remada-baixa'] }, { name: 'Remada baixa pegada aberta', muscle: 'Costas' }] },
  { id: 'remada-articulada', name: 'Remada articulada / máquina', aka: ['low row', 'remada hammer'], icon: '🚣', category: 'Costas', load: 'anilhas',
    adjustments: ['Altura do banco', 'Apoio do peito', 'Pegada'],
    movements: [{ name: 'Remada na máquina', muscle: 'Costas', ids: ['EX-135', 'remada-maquina'] }, { name: 'Remada unilateral na máquina', muscle: 'Costas' }] },
  { id: 'pulldown-articulado', name: 'Pulldown articulado', aka: ['puxada hammer'], icon: '🔽', category: 'Costas', load: 'anilhas',
    adjustments: ['Altura do banco', 'Rolo da coxa'],
    movements: [{ name: 'Puxada articulada', muscle: 'Costas' }, { name: 'Puxada articulada unilateral', muscle: 'Costas' }] },
  { id: 'graviton', name: 'Graviton (barra/paralela assistida)', aka: ['assisted pull-up'], icon: '🧗', category: 'Costas', load: 'assistida',
    adjustments: ['Pegada'],
    movements: [{ name: 'Barra fixa assistida', muscle: 'Costas', ids: ['EX-142', 'EX-187', 'barra-fixa'] }, { name: 'Paralelas assistidas', muscle: 'Tríceps', ids: ['EX-102', 'mergulho'] }] },
  { id: 't-bar', name: 'Remada cavalinho (T-bar)', icon: '🚣', category: 'Costas', load: 'anilhas',
    adjustments: ['Apoio do peito', 'Pegada'],
    movements: [{ name: 'Remada cavalinho', muscle: 'Costas', ids: ['EX-154', 'remada-cavalinho'] }] },

  // ---------- Ombros ----------
  { id: 'desenvolvimento-maquina', name: 'Desenvolvimento máquina', aka: ['shoulder press'], icon: '🙆', category: 'Ombros', load: 'placas',
    adjustments: ['Altura do banco', 'Pegada (neutra/pronada)'],
    movements: [{ name: 'Desenvolvimento na máquina', muscle: 'Ombros', ids: ['EX-073', 'desenvolvimento-maquina'] }] },
  { id: 'lateral-maquina', name: 'Elevação lateral máquina', icon: '🙆', category: 'Ombros', load: 'placas',
    adjustments: ['Altura do banco', 'Posição do apoio'],
    movements: [{ name: 'Elevação lateral na máquina', muscle: 'Ombros' }] },

  // ---------- Braços ----------
  { id: 'scott-maquina', name: 'Rosca Scott máquina', icon: '💪', category: 'Braços', load: 'placas',
    adjustments: ['Altura do banco'],
    movements: [{ name: 'Rosca Scott na máquina', muscle: 'Bíceps', ids: ['EX-028', 'rosca-scott'] }] },
  { id: 'triceps-maquina', name: 'Tríceps máquina', aka: ['dip machine'], icon: '💪', category: 'Braços', load: 'placas',
    adjustments: ['Altura do banco', 'Pegada'],
    movements: [{ name: 'Tríceps na máquina', muscle: 'Tríceps' }, { name: 'Mergulho na máquina', muscle: 'Tríceps' }] },

  // ---------- Multiestação ----------
  { id: 'crossover', name: 'Crossover / polia dupla', aka: ['cross', 'cable station'], icon: '✖️', category: 'Multiestação', load: 'cabo',
    adjustments: ['Altura da polia esquerda', 'Altura da polia direita', 'Pegador'],
    movements: [
      { name: 'Crucifixo no cross', muscle: 'Peito', ids: ['EX-120', 'crossover'] },
      { name: 'Tríceps na polia (corda)', muscle: 'Tríceps', ids: ['EX-099', 'triceps-pulley'] },
      { name: 'Tríceps na polia (barra)', muscle: 'Tríceps', ids: ['EX-091', 'triceps-barra-polia'] },
      { name: 'Rosca bayesiana na polia', muscle: 'Bíceps', ids: ['EX-026'] },
      { name: 'Rosca na polia baixa', muscle: 'Bíceps', ids: ['EX-035', 'rosca-polia'] },
      { name: 'Elevação lateral na polia', muscle: 'Ombros', ids: ['EX-068', 'elevacao-lateral-polia'] },
      { name: 'Face pull', muscle: 'Ombros', ids: ['EX-078', 'face-pull'] },
      { name: 'Coice de glúteo na polia', muscle: 'Glúteos', ids: ['EX-013', 'gluteo-polia'] },
      { name: 'Abdução de quadril na polia', muscle: 'Glúteos', ids: ['EX-016'] },
      { name: 'Pull through', muscle: 'Glúteos', ids: ['EX-020'] },
      { name: 'Abdominal na polia', muscle: 'Abdômen', ids: ['abdominal-polia'] },
    ], tip: 'A estação mais versátil da academia: anote a altura de cada polia para repetir o exercício igual.' },

  // ---------- Core ----------
  { id: 'abdominal-maquina', name: 'Abdominal máquina', icon: '🎯', category: 'Core', load: 'placas',
    adjustments: ['Altura do banco', 'Apoio dos pés'],
    movements: [{ name: 'Abdominal na máquina', muscle: 'Abdômen' }] },
  { id: 'paralelas', name: 'Estação de paralelas e elevação de pernas', aka: ['captain chair'], icon: '🎯', category: 'Core', load: 'peso corporal',
    adjustments: [],
    movements: [{ name: 'Elevação de pernas na paralela', muscle: 'Abdômen', ids: ['EX-197', 'elevacao-pernas'] }, { name: 'Mergulho nas paralelas', muscle: 'Tríceps', ids: ['EX-115', 'EX-102', 'mergulho'] }] },

  // ---------- Cardio ----------
  { id: 'esteira', name: 'Esteira', icon: '🏃', category: 'Cardio', load: 'cardio', adjustments: ['Inclinação', 'Velocidade'],
    movements: [{ name: 'Esteira', muscle: 'Cardio', ids: ['EX-177', 'esteira'] }, { name: 'Caminhada inclinada', muscle: 'Cardio' }] },
  { id: 'bike', name: 'Bicicleta ergométrica', icon: '🚴', category: 'Cardio', load: 'cardio', adjustments: ['Altura do banco', 'Carga'],
    movements: [{ name: 'Bicicleta ergométrica', muscle: 'Cardio', ids: ['bike'] }] },
  { id: 'eliptico', name: 'Elíptico / transport', icon: '🏃', category: 'Cardio', load: 'cardio', adjustments: ['Carga', 'Inclinação'],
    movements: [{ name: 'Elíptico', muscle: 'Cardio', ids: ['eliptico'] }] },
  { id: 'escada', name: 'Escada (stairmaster)', icon: '🪜', category: 'Cardio', load: 'cardio', adjustments: ['Velocidade'],
    movements: [{ name: 'Escada', muscle: 'Cardio', ids: ['EX-203'] }] },
  { id: 'remo', name: 'Remo ergômetro', icon: '🚣', category: 'Cardio', load: 'cardio', adjustments: ['Resistência', 'Apoio dos pés'],
    movements: [{ name: 'Remo ergômetro', muscle: 'Cardio' }] },
]

export const MACHINE_CATEGORIES = ['Pernas', 'Glúteos', 'Peito', 'Costas', 'Ombros', 'Braços', 'Core', 'Multiestação', 'Cardio'] as const
export const machineById = new Map(MACHINES.map((m) => [m.id, m]))

/** Equipamento (filtros do app) correspondente ao tipo de carga */
export function equipmentOf(m: Machine): string {
  if (m.id === 'smith') return 'Smith'
  if (m.load === 'cabo') return 'Polia'
  if (m.load === 'peso corporal') return 'Peso corporal'
  return 'Máquina'
}

/* ---------- Pesos livres e acessórios (passeio pela academia) ---------- */

export interface FreeItem { id: string; name: string; icon: string; equipment?: string }
export const FREE_ITEMS: FreeItem[] = [
  { id: 'barra-olimpica', name: 'Barra olímpica', icon: '🏋️', equipment: 'Barra' },
  { id: 'barra-w', name: 'Barra W / EZ', icon: '〰️', equipment: 'Barra' },
  { id: 'halteres', name: 'Halteres', icon: '🔩', equipment: 'Halteres' },
  { id: 'anilhas', name: 'Anilhas', icon: '⚫' },
  { id: 'kettlebell', name: 'Kettlebells', icon: '🔔', equipment: 'Kettlebell' },
  { id: 'rack', name: 'Rack / gaiola de agachamento', icon: '🔲' },
  { id: 'banco-reto', name: 'Banco reto', icon: '➖' },
  { id: 'banco-ajustavel', name: 'Banco inclinado / ajustável', icon: '📐' },
  { id: 'banco-declinado', name: 'Banco declinado', icon: '↘️' },
  { id: 'banco-scott', name: 'Banco Scott (livre)', icon: '💪' },
  { id: 'barra-fixa', name: 'Barra fixa', icon: '🧗', equipment: 'Peso corporal' },
  { id: 'paralelas-livre', name: 'Paralelas', icon: '🤸', equipment: 'Peso corporal' },
  { id: 'elasticos', name: 'Elásticos / mini bands', icon: '🎗️', equipment: 'Elástico' },
  { id: 'caixote', name: 'Caixote / step', icon: '📦' },
  { id: 'colchonete', name: 'Colchonetes / área livre', icon: '🧘', equipment: 'Peso corporal' },
]
export const freeById = new Map(FREE_ITEMS.map((f) => [f.id, f]))
export const DUMBBELL_MAX = [10, 20, 30, 40, 50]

export interface TourZone { id: string; title: string; icon: string; hint: string; free?: string[]; machines?: string[] }

/** Áreas do passeio, na ordem em que se anda por uma academia típica */
export const TOUR_ZONES: TourZone[] = [
  { id: 'livres', title: 'Pesos livres e racks', icon: '🏋️', hint: 'Vá até a área de halteres e barras.',
    free: FREE_ITEMS.map((f) => f.id), machines: ['smith', 't-bar', 'banco-45'] },
  { id: 'cabos', title: 'Cabos e polias', icon: '✖️', hint: 'Procure as estações com cabos: crossover, puxador e remada baixa.',
    machines: MACHINES.filter((m) => m.load === 'cabo').map((m) => m.id) },
  { id: 'pernas', title: 'Pernas e glúteos', icon: '🦵', hint: 'Agora a área de pernas: leg press, hack, cadeiras e mesas.',
    machines: MACHINES.filter((m) => (m.category === 'Pernas' || m.category === 'Glúteos') && m.load !== 'cabo' && !['banco-45'].includes(m.id)).map((m) => m.id) },
  { id: 'superiores', title: 'Peito, costas e ombros', icon: '💪', hint: 'Máquinas de empurrar e puxar da parte de cima.',
    machines: MACHINES.filter((m) => ['Peito', 'Costas', 'Ombros'].includes(m.category) && m.load !== 'cabo' && m.id !== 't-bar').map((m) => m.id) },
  { id: 'bracos', title: 'Braços e core', icon: '🎯', hint: 'Máquinas de bíceps, tríceps e abdômen.',
    machines: MACHINES.filter((m) => ['Braços', 'Core'].includes(m.category)).map((m) => m.id) },
  { id: 'cardio', title: 'Cardio', icon: '🏃', hint: 'Por fim, a área de esteiras e bikes.',
    machines: MACHINES.filter((m) => m.category === 'Cardio').map((m) => m.id) },
]

/** Deduz o equipamento disponível (filtros e IA) a partir do que foi marcado no passeio */
export function equipmentFromGym(machines: string[], free: string[]): string[] {
  const set = new Set<string>(['Peso corporal'])
  free.forEach((id) => { const e = freeById.get(id)?.equipment; if (e) set.add(e) })
  machines.forEach((id) => {
    const m = machineById.get(id); if (!m) return
    if (m.id === 'smith') set.add('Smith')
    else if (m.load === 'cabo') set.add('Polia')
    else if (['placas', 'anilhas', 'assistida'].includes(m.load)) set.add('Máquina')
  })
  const ORDER = ['Barra', 'Halteres', 'Máquina', 'Polia', 'Smith', 'Peso corporal', 'Kettlebell', 'Elástico']
  return ORDER.filter((e) => set.has(e))
}
