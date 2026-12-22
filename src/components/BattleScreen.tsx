import { useRef, useState } from 'react'
import { ArrowLeft, Clock, Heart, Shield, Skull, Sparkles, Swords, Zap } from 'lucide-react'
import { Battle, DirectionPad, type BattleHandle, type BattleStatus } from './Battle'
import { Heading, MissionBadge } from './Shared'
import { directionNames, distractions, formatTime, missions, potions, type GameState, type Potion } from '../game/data'

export function BattleScreen({state,onWin,onLose,onLeave,onConsume}:{state:GameState;onWin:(seconds:number)=>void;onLose?:(score:number)=>void;onLeave:()=>void;onConsume:(p:Potion)=>void}) {
  const mission=missions[state.active]
  const ref=useRef<BattleHandle>(null)
  const hitsRef=useRef(0)
  const [status,setStatus]=useState<BattleStatus>({hp:3,hits:0,target:mission.sequence[0],elapsed:0,remaining:5,shield:false,focused:false})
  const [lost,setLost]=useState(false)
  const [attempt,setAttempt]=useState(0)
  const [notice,setNotice]=useState('')
  const retry=()=>{
    setLost(false);setAttempt(a=>a+1);setNotice('');hitsRef.current=0
    setStatus({hp:3,hits:0,target:mission.sequence[0],elapsed:0,remaining:5,shield:false,focused:false})
  }
  const usePotion=(p:Potion)=>{
    if(ref.current?.potion(p)) {onConsume(p);setNotice(p+' potion used.')}
    else setNotice(p==='Energy'?'Your hearts are already full.':'This effect is already active.')
  }
  return <>
    <Heading eyebrow={'Day '+state.day+' · Speed run'} title={'Battle: '+mission.enemy}>Defeat your distraction by matching the rune sequence before your hearts run out.</Heading>
    <div className="panel arena-panel">
      <div className="arena-header"><MissionBadge index={state.active}/><span className="muted">vs. {distractions[state.assignments[state.active]]}</span>
        <span className="arena-time"><Clock size={16}/> {formatTime(status.elapsed)}</span></div>
      <div className="arena-hud">
        <div className="combatant hero-combatant">
          <span className="combatant-icon"><Shield size={19}/></span>
          <div className="health-meter"><strong>{state.name}</strong>
            <div className="progress-track" role="progressbar" aria-label="Hero health" aria-valuenow={status.hp} aria-valuemin={0} aria-valuemax={3}><i className="health-fill" style={{width:status.hp/3*100+'%'}}/></div>
            <span className="health-detail"><span className="hearts" aria-hidden="true">{[0,1,2].map(i=><Heart key={i} size={12} fill={i<status.hp?'currentColor':'none'} className={i<status.hp?'heart-full':'heart-empty'}/>)}</span> {status.shield?'Shield active':status.hp+' / 3 hearts'}</span>
          </div>
        </div>
        <span className="arena-versus" aria-hidden="true"><Swords size={18}/></span>
        <div className="combatant enemy-combatant">
          <span className="combatant-icon"><Skull size={19}/></span>
          <div className="health-meter"><strong>{mission.enemy}</strong>
            <div className="progress-track" role="progressbar" aria-label="Enemy health" aria-valuenow={8-status.hits} aria-valuemin={0} aria-valuemax={8}><i className="enemy-fill" style={{width:(8-status.hits)/8*100+'%'}}/></div>
            <span className="health-detail">Attack in {Math.ceil(status.remaining)}s</span>
          </div>
        </div>
      </div>
      <div className="arena-stage">
        <Battle key={attempt} ref={ref} mission={state.active} skin={state.skin} outfit={state.outfit} world={Math.floor((state.day-1)/7)}
          onStatus={next=>{hitsRef.current=next.hits;setStatus(next)}} onWin={onWin} onLose={()=>{setLost(true);onLose?.(hitsRef.current)}}/>
        {lost&&<div className="loss-overlay"><h2>Try again</h2><p>Your hearts ran out. Your commitment is still waiting.</p>
          <button className="primary" onClick={retry}>Retry battle</button></div>}
      </div>
      <div className="battle-controls">
        <div className="battle-prompt"><span className="eyebrow">Match rune {Math.min(status.hits+1,8)} / 8</span>
          <strong><span aria-hidden="true">{['↑','→','↓','←'][status.target]}</span> {directionNames[status.target]}</strong>
          <div className="rune-progress" aria-label={status.hits+' of 8 runes matched'}>{Array.from({length:8},(_,i)=><i key={i} className={i<status.hits?'filled':i===status.hits?'next':''}/>)}</div>
        </div>
        <div className="input-row"><DirectionPad target={status.target} onPress={d=>ref.current?.press(d)}/>
          <p>Use arrow keys, WASD, or click the matching rune.</p></div>
      </div>
    </div>
    <div className="battle-bottom"><div className="potion-tools"><span className="eyebrow">Potions</span>
      {potions.map((p,i)=>{const Icon=[Sparkles,Shield,Zap][i];return <button key={p.name} className="secondary" disabled={!state.inventory[p.name]||lost} onClick={()=>usePotion(p.name)}><Icon size={16}/> {p.name} ×{state.inventory[p.name]}</button>})}</div>
      <button className="secondary" onClick={onLeave}><ArrowLeft size={16}/> Preparation</button></div>
    {notice&&<p className="muted" role="status">{notice}</p>}
    <p className="muted"><Swords size={15}/> Personal best: {state.best[state.active]?formatTime(state.best[state.active]):'No record yet'}</p>
  </>
}
