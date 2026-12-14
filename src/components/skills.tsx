import { Ico } from '../ui'
import { SKILLS, type levelFrom } from '../gamification'

type Lv = ReturnType<typeof levelFrom>

/** Linha de uma skill (FOR / VIG): nível, rank e barra até o próximo nível */
export function SkillRow({ skill, lv, big }: { skill: keyof typeof SKILLS; lv: Lv; big?: boolean }) {
  const s = SKILLS[skill]
  const pct = lv.max ? 100 : Math.min(100, (lv.into / lv.need) * 100)
  return (
    <div className={'skill-row' + (big ? ' big' : '')}>
      <div className="row" style={{ gap: 8 }}>
        <span className="skill-abbr" style={{ color: lv.rank.color, borderColor: lv.rank.color + '66' }}>{s.abbr}</span>
        <div className="spacer" style={{ minWidth: 0 }}>
          <strong><Ico n={skill === 'FOR' ? 'strength' : 'lungs'} />{s.name}</strong> <span className="small muted">· {lv.rank.name}</span>
        </div>
        <strong style={{ color: lv.rank.color, fontSize: big ? '1.3rem' : '1.1rem' }}>Nv {lv.level}</strong>
      </div>
      <div className="progress-bar" style={{ marginTop: 6 }}><div style={{ width: `${pct}%`, background: lv.rank.color }} /></div>
      <div className="small muted" style={{ marginTop: 4 }}>
        {lv.max ? `Nível máximo · ${lv.total.toLocaleString('pt-BR')} XP` : `${(lv.need - lv.into).toLocaleString('pt-BR')} XP para o nível ${lv.level + 1}`}
      </div>
    </div>
  )
}
