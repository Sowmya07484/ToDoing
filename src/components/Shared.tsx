import { BookOpen, Flag, Code2, Zap, Music2, Footprints, ScrollText, Crown, UserRound, Target, EyeOff, Swords, Timer, Trophy, Check, type LucideIcon } from 'lucide-react'
import { missions, type Phase } from '../game/data'

const icons:LucideIcon[]=[BookOpen,Flag,Code2,Zap,Music2,Footprints,ScrollText,Crown]
export function MissionIcon({index,size=24}:{index:number;size?:number}) {
  const Icon=icons[index] || BookOpen
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true"/>
}
const steps=['Character','Missions','Distractions','Battle','Focus','Rewards']
const phases:Phase[]=['hero','missions','distractions','battle','focus','reward']
const stepIcons=[UserRound,Target,EyeOff,Swords,Timer,Trophy]
export function Stepper({phase}:{phase:Phase}) {
  const current=phase==='finished'?6:phases.indexOf(phase)
  return <div className="stepper" aria-label="Adventure progress">
    {steps.map((step,i)=>{
      const Icon=stepIcons[i]
      return <div className={'step '+(i===current?'current':i<current?'done':'')} key={step} aria-label={step+(i===current?', current':i<current?', complete':'')} aria-current={i===current?'step':undefined}>
        <span className="step-number">{i<current?<Check size={16}/>:<Icon size={17}/>}</span>
        <span className="step-label"><small>{String(i+1).padStart(2,'0')}</small>{step}</span>
      </div>
    })}
  </div>
}
export function Heading({eyebrow,title,children}:{eyebrow:string;title:string;children:React.ReactNode}) {
  return <div className="section-heading"><div className="eyebrow"><span className="tiny-diamond"/> {eyebrow}</div>
    <h1>{title}</h1><p>{children}</p></div>
}
export function MissionBadge({index}:{index:number}) {
  return <span className="mission-badge"><MissionIcon index={index}/><span>{missions[index].name}</span></span>
}
