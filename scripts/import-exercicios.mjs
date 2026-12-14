// Converte a planilha do banco de exercícios (exportada como CSV) em src/data/catalogo.json.
// Uso: baixe as abas "Exercicios", "Videos_Fontes" e "Insights_FAQ" como CSV para data/exercicios.csv e data/videos.csv
//      e rode:  npm run importar
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { limparDica } from './limpar-citacoes.mjs'

function parseCSV(text) {
  const rows = []; let row = []; let cell = ''; let q = false
  text = text.replace(/^﻿/, '')
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()))
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}

const MUSCLES = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Antebraço', 'Quadríceps', 'Posterior', 'Glúteos', 'Panturrilha', 'Abdômen', 'Cardio', 'Mobilidade']
// A planilha usa nomes livres ("Peitoral", "Abdômen / Core", "Mobilidade / Ombros"…): o grupo principal é o 1º termo
const MUSCLE_ALIAS = {
  peitoral: 'Peito', peito: 'Peito', 'antebraços': 'Antebraço', 'antebraço': 'Antebraço',
  'posteriores de coxa': 'Posterior', posteriores: 'Posterior', posterior: 'Posterior',
  panturrilhas: 'Panturrilha', panturrilha: 'Panturrilha', core: 'Abdômen', 'abdômen': 'Abdômen', abdominal: 'Abdômen',
  mobilidade: 'Mobilidade', flexibilidade: 'Mobilidade', alongamento: 'Mobilidade',
}
function muscleOf(txt) {
  const first = txt.split('/')[0].trim()
  return MUSCLE_ALIAS[first.toLowerCase()] ?? (MUSCLES.includes(first) ? first : null)
}
const TIERS = ['S+', 'S', 'A', 'B', 'C', 'D', 'F']

// Equipamento principal (para os filtros do app), a partir do texto livre da planilha
function mainEquipment(txt) {
  const first = txt.split(/[\/+]/)[0]
  const r = equipFrom(first)
  return r === 'Outro' ? equipFrom(txt) : r
}
function equipFrom(txt) {
  const t = txt.toLowerCase()
  if (t.includes('barra fixa')) return 'Peso corporal'
  if (t.includes('smith')) return 'Smith'
  if (t.includes('polia') || t.includes('cabo')) return 'Polia'
  if (t.includes('máquina') || t.includes('maquina')) return 'Máquina'
  if (t.includes('barra')) return 'Barra'
  if (t.includes('halter')) return 'Halteres'
  if (t.includes('kettlebell')) return 'Kettlebell'
  if (t.includes('elástico') || t.includes('band')) return 'Elástico'
  if (t.includes('peso corporal')) return 'Peso corporal'
  if (t.includes('banco') || t.includes('caixote')) return 'Peso corporal'
  return 'Outro'
}

function toSeconds(ts) {
  const p = ts.split(':').map(Number)
  if (p.some(Number.isNaN)) return undefined
  return p.reduce((a, n) => a * 60 + n, 0)
}

const videos = Object.fromEntries(parseCSV(readFileSync('data/videos.csv', 'utf8')).map((v) => [v.ID_Video, v]))
const rows = parseCSV(readFileSync('data/exercicios.csv', 'utf8'))
const problems = []

const catalog = rows.map((r) => {
  const id = r.ID_Exercicio
  // "A Tier" → A; "Não Ranqueado (Rotina)" → sem tier
  const tier = /n[ãa]o ranqueado/i.test(r.Tier) ? '' : r.Tier.replace(/\s*tier\s*/i, '').trim().toUpperCase()
  const muscle = muscleOf(r.Grupo_Muscular)
  if (!muscle) problems.push(`${id}: grupo muscular "${r.Grupo_Muscular}" não existe no app`)
  if (tier && !TIERS.includes(tier)) problems.push(`${id}: tier "${r.Tier}" inválido`)
  const v = videos[r.ID_Video]
  if (r.ID_Video && !v) problems.push(`${id}: vídeo ${r.ID_Video} não está na aba Videos_Fontes`)
  const sec = r.Timestamp_Video ? toSeconds(r.Timestamp_Video) : undefined
  let videoUrl
  if (v?.URL_Video) {
    const u = new URL(v.URL_Video.replace(/^http:/, 'https:'))
    if (sec != null) u.searchParams.set('t', `${sec}s`)
    videoUrl = u.toString()
  }
  return {
    id,
    name: r.Nome_PT,
    nameEn: r.Nome_EN || undefined,
    muscle: muscle ?? 'Abdômen',
    muscleDetail: r.Grupo_Muscular.includes('/') ? r.Grupo_Muscular : undefined,
    equipment: mainEquipment(r.Equipamento),
    equipmentDetail: r.Equipamento || undefined,
    focus: r.Regiao_Foco || undefined,
    tier: tier || undefined,
    highlight: r.Destaque_Regiao && r.Destaque_Regiao !== 'Não' ? r.Destaque_Regiao : undefined,
    pattern: r.Padrao_Movimento || undefined,
    tips: limparDica(r.Dicas_Execucao_Biomecanica) || undefined, // sem citar criadores: só o link do vídeo
    videoUrl,
    videoTime: r.Timestamp_Video || undefined,
  }
})

const ids = new Set()
for (const c of catalog) { if (ids.has(c.id)) problems.push(`${c.id}: ID repetido`); ids.add(c.id) }

// Grupos que a planilha cobre de verdade (≥ 10 exercícios): lá os exercícios básicos do app são escondidos
const perMuscle = catalog.reduce((m, c) => ((m[c.muscle] = (m[c.muscle] ?? 0) + 1), m), {})
const covered = Object.keys(perMuscle).filter((m) => perMuscle[m] >= 10)
const version = createHash('sha1').update(JSON.stringify(catalog)).digest('hex').slice(0, 12)
writeFileSync('src/data/catalogo.json', JSON.stringify({ version, covered, exercises: catalog }, null, 1) + '\n')
console.log(`✓ ${catalog.length} exercícios importados; grupos cobertos: ${covered.join(', ')}`)
if (problems.length) { console.warn('⚠ Problemas encontrados:\n  ' + problems.join('\n  ')); process.exitCode = 1 }
