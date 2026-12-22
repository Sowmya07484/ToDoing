import { useEffect } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock, Compass, Coins, MapPin, Sparkles, Sun, Timer, Trophy, UserRound, Zap } from 'lucide-react'
import { HeroSprite, WorldScene } from './Art'
import { Heading, MissionBadge, MissionIcon } from './Shared'
import { distractions, formatTime, missions, starterOutfits, worlds, type GameState } from '../game/data'
import { skins } from '../game/art'

type Update=(patch:Partial<GameState>)=>void
export function HeroScreen({state,update,onContinue}:{state:GameState;update:Update;onContinue:()=>void}) {
  return <>
    <Heading eyebrow="Adventure setup · 01" title="Create your character">Every great journey begins with a hero. Make this one yours.</Heading>
    <div className="hero-layout">
      <div className="scene-frame">
        <WorldScene skin={state.skin} outfit={state.outfit}/>
        <div className="scene-vignette"/>
        <span className="scene-corner top-left"/><span className="scene-corner top-right"/>
        <span className="scene-corner bottom-left"/><span className="scene-corner bottom-right"/>
        <div className="scene-top"><span className="live-tag"><i/> LIVE PREVIEW</span><span className="compass-mark"><Compass size={27}/></span></div>
        <div className="scene-caption"><span className="scene-kicker"><MapPin size={13}/> FIRST DESTINATION</span>
          <h2>Whispering Vale</h2><p>World 01 <span>·</span> The beginning</p></div>
      </div>
      <form className="panel hero-form" onSubmit={e=>{e.preventDefault();onContinue()}}>
        <div className="panel-title"><span className="panel-icon"><UserRound size={20}/></span><div><h2>Hero details</h2><p>Customize your adventurer</p></div></div>
        <div className="form-divider"/>
        <label className="field-label" htmlFor="hero-name">Character name</label>
        <input id="hero-name" maxLength={24} value={state.name} onChange={e=>update({name:e.target.value})} placeholder="Enter your hero's name" required autoComplete="off"/>
        <fieldset><legend className="field-label">Skin tone</legend>
          <div className="skin-options">{skins.map((color,i)=><button type="button" key={color} className={'skin-option '+(state.skin===i?'selected':'')} onClick={()=>update({skin:i})} aria-label={'Skin tone '+(i+1)} aria-pressed={state.skin===i}>
            <span style={{background:color}}>{state.skin===i&&<Check size={15}/>}</span>
          </button>)}</div>
        </fieldset>
        <fieldset><legend className="field-label">Starter outfit</legend>
          <div className="outfit-options">{starterOutfits.map(outfit=><button type="button" key={outfit} className={'outfit-option '+(state.outfit===outfit?'selected':'')} onClick={()=>update({outfit})} aria-pressed={state.outfit===outfit}>
            <HeroSprite skin={state.skin} outfit={outfit} size={36}/><span>{outfit}</span>
          </button>)}</div>
        </fieldset>
        <button className="primary full" type="submit" disabled={!state.name.trim()}>Continue to missions <ArrowRight size={18}/></button>
      </form>
    </div>
  </>
}

export function MissionScreen({state,update,onNext,onBack}:{state:GameState;update:Update;onNext:()=>void;onBack:()=>void}) {
  const toggle=(index:number)=>{
    const selected=state.selected.includes(index)?state.selected.filter(i=>i!==index):state.selected.length<3?[...state.selected,index]:state.selected
    update({selected,assignments:{}})
  }
  return <>
    <Heading eyebrow={'Day '+state.day+' · Mission board'} title="Choose your missions">Pick one to three commitments for today. Finish them all to complete the day.</Heading>
    <div className="mission-grid">{missions.map((m,i)=><button key={m.name} className={'mission-card '+(state.selected.includes(i)?'selected':'')} onClick={()=>toggle(i)} aria-pressed={state.selected.includes(i)} disabled={state.selected.length===3&&!state.selected.includes(i)}>
      <span className="mission-index">{String(i+1).padStart(2,'0')}</span>
      <span className="mission-symbol"><MissionIcon index={i} size={30}/></span><span className="mission-card-name">{m.name}</span>
      <span className="muted">Opponent · {m.enemy}</span><span className="card-check">{state.selected.includes(i)&&<Check size={15}/>}</span>
    </button>)}</div>
    <div className="action-row"><button className="secondary" onClick={onBack}><ArrowLeft size={17}/> Back</button><span className="muted">{state.selected.length} / 3 selected</span>
      <button className="primary" disabled={!state.selected.length} onClick={onNext}>Assign distractions <ArrowRight size={18}/></button></div>
  </>
}
export function DistractionScreen({state,update,onNext,onBack}:{state:GameState;update:Update;onNext:()=>void;onBack:()=>void}) {
  return <>
    <Heading eyebrow={'Day '+state.day+' · Mission preparation'} title="Name your distractions">Each mission has its own enemy. Assign exactly one distraction to each commitment.</Heading>
    <div className="stack">{state.selected.map(i=><div className="panel assignment" key={i}>
      <MissionBadge index={i}/><label htmlFor={'distraction-'+i}>Distraction</label>
      <select id={'distraction-'+i} value={state.assignments[i]??''} onChange={e=>update({assignments:{...state.assignments,[i]:Number(e.target.value)}})}>
        <option value="" disabled>Choose a distraction</option>{distractions.map((d,j)=><option value={j} key={d}>{d}</option>)}
      </select>
    </div>)}</div>
    <div className="action-row"><button className="secondary" onClick={onBack}><ArrowLeft size={17}/> {state.completed.length?'Return to battle':'Back'}</button>
      <button className="primary" disabled={!state.selected.every(i=>state.assignments[i]!==undefined)} onClick={onNext}>Enter battle <ArrowRight size={18}/></button></div>
  </>
}

export function FocusScreen({state,update,onQuick,onFinish}:{state:GameState;update:Update;onQuick:()=>void;onFinish:()=>void}) {
  useEffect(()=>{
    if(!state.timerRunning || !state.timerEnd) return
    const tick=()=>{
      const left=Math.max(0,Math.ceil((state.timerEnd!-Date.now())/1000))
      if(left===0) {update({timerRunning:false,timerRemaining:0,timerEnd:null});onFinish()}
      else update({timerRemaining:left})
    }
    tick(); const id=window.setInterval(tick,1000)
    return ()=>window.clearInterval(id)
  },[state.timerRunning,state.timerEnd,update,onFinish])
  const toggle=()=>{
    if(state.timerRunning) update({timerRunning:false,timerEnd:null})
    else update({timerRunning:true,timerEnd:Date.now()+state.timerRemaining*1000})
  }
  return <>
    <Heading eyebrow="After the battle" title="Seal your commitment">The creature is defeated. Choose how to complete your real world mission.</Heading>
    <div className="focus-grid">
      <div className="panel choice-panel"><span className="large-icon"><Zap/></span><h2>Quick Complete</h2>
        <p>Simulate completion immediately. No focus time is recorded.</p>
        <button className="secondary" onClick={onQuick}>Simulate completion <ArrowRight size={17}/></button></div>
      <div className="panel choice-panel"><span className="large-icon"><Timer/></span><h2>Pomodoro Focus</h2>
        <p>Work on your mission for a real 25 minute focus session.</p>
        <div className="timer-display">{formatTime(state.timerRemaining)}</div>
        <button className="primary" onClick={toggle}>{state.timerRunning?'Pause timer':state.timerRemaining<1500?'Resume timer':'Start focus timer'}</button>
      </div>
    </div>
  </>
}
export function RewardScreen({state,onNext}:{state:GameState;onNext:()=>void}) {
  const mission=state.active
  return <>
    <Heading eyebrow="Victory · Rewards" title="Quest rewards">A commitment completed. Your adventure grows stronger.</Heading>
    <div className="panel reward-panel"><span className="reward-emblem"><Trophy size={38}/></span>
      <h2>{missions[mission].name} complete</h2>
      <div className="reward-stats"><span><Sparkles/> +40 XP</span><span><Coins/> +20 coins</span><span><Clock/> {formatTime(state.lastTime)}</span></div>
      <div className="progress-track"><i style={{width:(state.completed.length/state.selected.length*100)+'%'}}/></div>
      <p>{state.completed.length} of {state.selected.length} commitments complete · Level {Math.floor(state.xp/100)+1}</p>
      <button className="primary" onClick={onNext}>{state.completed.length===state.selected.length?'Complete day':'Next battle'} <ArrowRight size={18}/></button>
    </div>
  </>
}
export function FinishedScreen({state,onNext,onMap}:{state:GameState;onNext:()=>void;onMap:()=>void}) {
  return <>
    <Heading eyebrow="Journey milestone" title={state.day===21?'Adventure complete':'Day complete'}>All your selected commitments are complete. Take a moment to celebrate.</Heading>
    <div className="scene-frame finished-scene"><WorldScene skin={state.skin} outfit={state.outfit} world={Math.floor((state.day-1)/7)}/>
      <div className="scene-vignette"/><div className="scene-caption"><span className="scene-kicker"><Sun size={14}/> DAY {state.day} COMPLETE</span>
        <h2>{worlds[Math.floor((state.day-1)/7)]}</h2><p>{state.name} · {state.xp} XP</p></div></div>
    <div className="action-row"><button className="secondary" onClick={onMap}><Compass size={17}/> View journey map</button>
      {state.day<21&&<button className="primary" onClick={onNext}>Start day {state.day+1} <ArrowRight size={18}/></button>}</div>
  </>
}
