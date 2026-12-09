import { ageFrom, bmi, db, doneSets, getProfile, MEASURES } from '../db'
import { weeklyStats } from '../gamification'
import { freeById, machineById } from '../data/maquinas'
import guia from './guia-mestre.md?raw'

export const GUIA_MESTRE = guia

const fmtDay = (ts: number) => new Date(ts).toLocaleDateString('pt-BR')
const line = (label: string, v: unknown) => (v === undefined || v === null || v === '' ? null : `- **${label}:** ${v}`)

/** Monta, em Markdown, tudo o que a IA pode saber sobre o usuário e o app neste momento */
export async function buildContext() {
  const [profile, logs, sessions, active, exercises] = await Promise.all([
    getProfile(),
    db.bodyLogs.orderBy('date').toArray(),
    db.sessions.orderBy('startedAt').toArray(),
    db.plans.filter((p) => p.active).first(),
    db.exercises.toArray(),
  ])
  const exName = new Map(exercises.map((e) => [e.id, e.name]))
  const catalog = exercises.filter((e) => !e.hidden)
  const done = sessions.filter((s) => s.finishedAt)
  const lastWeight = [...logs].reverse().find((l) => l.weight)?.weight
  const imc = bmi(lastWeight, profile?.heightCm)
  const out: string[] = []

  out.push('## Perfil do usuário')
  if (profile) {
    out.push([
      line('Nome', profile.name),
      line('Idade', ageFrom(profile.birthDate) && `${ageFrom(profile.birthDate)} anos`),
      line('Sexo', profile.sex),
      line('Altura', profile.heightCm && `${profile.heightCm} cm`),
      line('Peso atual', lastWeight && `${lastWeight} kg`),
      line('IMC', imc && imc.toFixed(1)),
      line('Meta de peso', profile.weightGoal && `${profile.weightGoal} kg`),
      line('Objetivo', profile.goal),
      line('Nível', profile.level),
      line('Tempo de treino', profile.experience),
      line('Meta semanal', `${profile.daysPerWeek} treinos`),
      line('Tempo por treino', `${profile.minutes} min`),
      line('Local', profile.location),
      line('Equipamento disponível', profile.equipment.join(', ') || 'não informado'),
      line('Academia', profile.gymName),
      line('Pesos livres e acessórios', profile.gymFree?.length ? profile.gymFree.map((id) => freeById.get(id)?.name).filter(Boolean).join(', ') : undefined),
      line('Halter mais pesado', profile.dumbbellMax ? `${profile.dumbbellMax}${profile.dumbbellMax >= 50 ? '+' : ''} kg` : undefined),
      line('Máquinas da academia', profile.gymMachines?.length
        ? profile.gymMachines.map((id) => machineById.get(id)?.name).filter(Boolean).join(', ')
        : 'não informadas (assuma uma academia comum)'),
      line('Prioridade muscular', profile.focus || 'equilibrado'),
      line('Lesões / limitações', profile.restrictions || 'nenhuma informada'),
      line('Observações', profile.notes),
      line('Objetivos secundários', profile.health?.secondaryGoals?.join(', ')),
      line('Prazo da meta', profile.health?.targetDate),
      line('Motivação', profile.health?.motivation),
      line('Esportes praticados', profile.health?.sports),
      line('Exercícios que gosta', profile.health?.likes),
      line('Exercícios a evitar (pedido do usuário)', profile.health?.avoid),
    ].filter(Boolean).join('\n'))
    const h = profile.health
    if (h?.injuries?.length) {
      out.push('\n### Lesões, dores e limitações por região')
      out.push(h.injuries.map((i) => `- ${i.region}: ${i.kind.toLowerCase()} ${i.status === 'atual' ? `atual, dor ${i.pain ?? 0}/10` : 'já recuperada'}`
        + (i.triggers?.length ? `; piora ao: ${i.triggers.join(', ').toLowerCase()}` : '') + (i.note ? `; ${i.note}` : '')).join('\n'))
    }
    if (h?.parq?.length) out.push(`\n**Prontidão (PAR-Q): respondeu SIM em ${h.parq.length} pergunta(s) — ${h.parq.join(', ')}.** Use intensidade conservadora.`)
  } else out.push('_Perfil não preenchido._')

  out.push('\n## Medidas corporais')
  const recentLogs = logs.slice(-5)
  out.push(recentLogs.length
    ? recentLogs.map((l) => `- ${fmtDay(l.date)}: ` + MEASURES.filter((m) => l[m.key] != null).map((m) => `${m.label} ${l[m.key]} ${m.unit}`).join(', ')).join('\n')
    : '_Sem registros._')

  out.push('\n## Constância')
  const goal = profile?.daysPerWeek ?? 3
  const ws = weeklyStats(done, goal)
  const fourWeeks = done.filter((s) => s.startedAt > Date.now() - 28 * 86400000).length
  out.push([
    `- Treinos concluídos no total: ${done.length}`,
    `- Treinos nas últimas 4 semanas: ${fourWeeks}`,
    `- Sequência atual: ${ws.streak} semana(s) batendo a meta de ${goal}`,
  ].join('\n'))

  out.push('\n## Histórico recente')
  const recent = done.slice(-10).reverse()
  out.push(recent.length
    ? recent.map((s) => {
      const tops = s.entries.map((e) => {
        const sets = e.sets.filter((x) => x.done)
        if (!sets.length) return null
        const best = sets.reduce((a, b) => ((b.load ?? 0) > (a.load ?? 0) ? b : a))
        return `${exName.get(e.exerciseId) ?? e.exerciseId} ${best.load ?? 0}kg×${best.reps ?? 0}`
      }).filter(Boolean)
      return `- ${fmtDay(s.startedAt)} · ${s.workoutName} · ${doneSets(s)} séries · ${tops.join('; ')}`
    }).join('\n')
    : '_Nenhum treino registrado ainda._')

  out.push('\n## Ficha ativa')
  out.push(active
    ? `**${active.name}**\n` + active.workouts.map((w) =>
      `- ${w.name}: ` + w.items.map((it) => `${exName.get(it.exerciseId) ?? it.exerciseId} (${it.sets}×${it.reps})`).join(', ')).join('\n')
    : '_Nenhuma ficha ativa._')

  out.push('\n## Catálogo de exercícios')
  out.push('`ID | nome | grupo | equipamento | tier | foco`')
  out.push(catalog.map((e) =>
    [e.id, e.name + (e.custom ? ' (criado pelo usuário)' : ''), e.muscle, e.equipmentDetail ?? e.equipment, e.tier ? `tier ${e.tier}` : '', e.focus ?? ''].filter(Boolean).join(' | '),
  ).join('\n'))

  return { markdown: out.join('\n'), validIds: new Set(catalog.map((e) => e.id)) }
}
