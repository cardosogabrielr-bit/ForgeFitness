/* Resumo do app para o painel do admin (só números agregados + últimos cadastros) */
const DIA = 86400000

export function idade(birth, agora) {
  if (!birth) return null
  const b = new Date(birth); if (isNaN(b)) return null
  const a = (agora - b.getTime()) / (365.25 * DIA)
  return a > 5 && a < 110 ? Math.floor(a) : null
}
const faixa = (a) => (a == null ? 'Não informado' : a < 18 ? '<18' : a < 25 ? '18–24' : a < 35 ? '25–34' : a < 45 ? '35–44' : a < 55 ? '45–54' : '55+')
const conta = (arr) => Object.entries(arr.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])

/**
 * users: [{ uid, email, nome, provedor, criado, ultimoAcesso }]
 * sessoes: [{ uid, finishedAt, forge }]
 * perfis: Map uid → profile
 */
export function resumir({ users, sessoes, perfis, agora = Date.now() }) {
  const ativos = (dias) => new Set(sessoes.filter((s) => s.finishedAt >= agora - dias * DIA).map((s) => s.uid)).size
  const acessaram = (dias) => users.filter((u) => u.ultimoAcesso >= agora - dias * DIA).length
  const novos = (dias) => users.filter((u) => u.criado >= agora - dias * DIA).length
  const treinos = (dias) => sessoes.filter((s) => s.finishedAt >= agora - dias * DIA).length
  const porUser = sessoes.reduce((m, s) => m.set(s.uid, (m.get(s.uid) ?? 0) + 1), new Map())
  const ps = [...perfis.values()]
  return {
    cadastrados: users.length,
    novos: { d1: novos(1), d7: novos(7), d30: novos(30) },
    acessaram: { d1: acessaram(1), d7: acessaram(7), d30: acessaram(30) },
    treinaram: { d1: ativos(1), d7: ativos(7), d30: ativos(30) },
    treinos: { d7: treinos(7), d30: treinos(30), total: sessoes.length, forge30: sessoes.filter((s) => s.forge && s.finishedAt >= agora - 30 * DIA).length },
    provedores: conta(users.map((u) => u.provedor)),
    objetivos: conta(ps.map((p) => p.goal || 'Não informado')),
    sexo: conta(ps.map((p) => p.sex || 'Não informado')),
    nivel: conta(ps.map((p) => p.level || 'Não informado')),
    idade: conta(ps.map((p) => faixa(idade(p.birthDate, agora)))),
    local: conta(ps.map((p) => p.location || 'Não informado')),
    diasSemana: conta(ps.map((p) => (p.daysPerWeek ? `${p.daysPerWeek}x` : 'Não informado'))),
    ultimos: [...users].sort((a, b) => b.criado - a.criado).slice(0, 15)
      .map((u) => ({ ...u, treinos: porUser.get(u.uid) ?? 0, objetivo: perfis.get(u.uid)?.goal ?? null })),
  }
}
