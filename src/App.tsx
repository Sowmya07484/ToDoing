import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Coins, Compass, Map, ShoppingBag, Volume2, VolumeX, WandSparkles } from 'lucide-react'
import { Crest } from './components/Art'
import { Stepper } from './components/Shared'
import { HeroScreen, MissionScreen, DistractionScreen, FocusScreen, RewardScreen, FinishedScreen } from './components/Screens'
import { Journey, Store } from './components/Journey'
import { initialState, loadState, potions, shopOutfits, STORAGE_KEY, type GameState, type Potion } from './game/data'
import type { Outfit } from './game/art'

const BattleScreen=lazy(()=>import('./components/BattleScreen').then(m=>({default:m.BattleScreen})))

function tone() {
  try {
    const ctx=new AudioContext(), osc=ctx.createOscillator(), gain=ctx.createGain()
    osc.type='sine'; osc.frequency.setValueAtTime(523.25,ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(783.99,ctx.currentTime+.12)
    gain.gain.setValueAtTime(.045,ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.2)
    osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.2)
    osc.onended=()=>{void ctx.close()}
  } catch { /* Audio is optional. */ }
}
export default function App() {
  const [state,setState]=useState<GameState>(loadState)
  const [view,setView]=useState<'game'|'map'|'store'>('game')
  const [sound,setSound]=useState(false)
  const [confirmRestart,setConfirmRestart]=useState(false)
  useEffect(()=>{try {localStorage.setItem(STORAGE_KEY,JSON.stringify(state))} catch { /* Storage may be unavailable. */ }},[state])
  useEffect(()=>{window.scrollTo(0,0)},[state.phase,view])
  const update=useCallback((patch:Partial<GameState>)=>setState(s=>({...s,...patch})),[])
  const go=(patch:Partial<GameState>)=>{if(sound) tone();update(patch)}
  const beginBattle=()=>{
    const next=state.selected.find(i=>!state.completed.includes(i))
    if(next!==undefined) go({phase:'battle',active:next})
  }
  const win=useCallback((seconds:number)=>{
    setState(s=>({...s,phase:'focus',lastTime:seconds,timerEnd:null,timerRemaining:1500,timerRunning:false,
      best:{...s.best,[s.active]:Math.min(s.best[s.active]??Infinity,seconds)}}))
  },[])
  const complete=useCallback(()=>{
    setState(s=>{
      if(s.phase!=='focus' || s.completed.includes(s.active)) return s
      const completed=[...s.completed,s.active]
      const daysDone=completed.length===s.selected.length?[...new Set([...s.daysDone,s.day])]:s.daysDone
      return {...s,phase:'reward',completed,daysDone,xp:s.xp+40,coins:s.coins+20,timerRunning:false,timerEnd:null}
    })
  },[])
  const nextDay=()=>{
    if(state.day>=21) return
    go({day:state.day+1,phase:'missions',selected:[],assignments:{},completed:[],active:0,
      timerEnd:null,timerRunning:false,timerRemaining:1500,lastTime:0})
  }
  const buyOutfit=(outfit:Outfit)=>{
    setState(s=>{
      if(!shopOutfits.includes(outfit)) return s
      if(s.owned.includes(outfit)) return {...s,outfit}
      if(s.coins<60) return s
      return {...s,coins:s.coins-60,outfit,owned:[...s.owned,outfit]}
    })
    if(sound) tone()
  }
  const buyPotion=(p:Potion)=>{
    setState(s=>{
      const cost=potions.find(item=>item.name===p)!.cost
      if(s.coins<cost) return s
      return {...s,coins:s.coins-cost,inventory:{...s.inventory,[p]:s.inventory[p]+1}}
    })
    if(sound) tone()
  }
  const consume=(p:Potion)=>setState(s=>({...s,inventory:{...s.inventory,[p]:Math.max(0,s.inventory[p]-1)}}))
  const nav=(next:'map'|'store')=>{setView(next);if(sound) tone()}
  return <div className="app-shell">
    <header className="site-header">
      <div className="header-inner">
        <div className="brand"><span className="brand-crest"><Crest size={47}/></span>
          <div><div className="brand-name">ToDoing<span>.</span></div><div className="brand-sub">Turn your goals into an adventure</div></div>
        </div>
        <nav className="header-nav" aria-label="Adventure navigation">
          <button className="nav-button" aria-label="Journey map" disabled={state.phase==='battle'} onClick={()=>nav('map')}><Map size={18}/><span>Journey map</span></button>
          <button className="nav-button" aria-label="Store" disabled={state.phase==='battle'} onClick={()=>nav('store')}><ShoppingBag size={18}/><span>Store</span></button>
          <span className="nav-divider"/>
          <span className="coin-pill" title="Coins"><Coins size={17}/>{state.coins}</span>
          <button className="icon-button" aria-label={sound?'Mute sound':'Enable sound'} title={sound?'Mute sound':'Enable sound'} onClick={()=>{if(!sound) tone();setSound(!sound)}}>{sound?<Volume2 size={19}/>:<VolumeX size={19}/>}</button>
        </nav>
      </div>
    </header>
    <main className="main-wrap">
      {view==='game'?<>
        <Stepper phase={state.phase}/>
        {state.phase==='hero'&&<HeroScreen state={state} update={update} onContinue={()=>{if(state.name.trim()) go({name:state.name.trim(),phase:'missions'})}}/>}
        {state.phase==='missions'&&<MissionScreen state={state} update={update} onBack={()=>go({phase:'hero'})} onNext={()=>go({phase:'distractions'})}/>}
        {state.phase==='distractions'&&<DistractionScreen state={state} update={update} onBack={()=>state.completed.length?beginBattle():go({phase:'missions'})} onNext={beginBattle}/>}
        {state.phase==='battle'&&<Suspense fallback={<p className="muted">Preparing the arena…</p>}><BattleScreen state={state} onWin={win} onLeave={()=>go({phase:'distractions'})} onConsume={consume}/></Suspense>}
        {state.phase==='focus'&&<FocusScreen state={state} update={update} onQuick={complete} onFinish={complete}/>}
        {state.phase==='reward'&&<RewardScreen state={state} onNext={()=>{
          if(state.completed.length===state.selected.length) go({phase:'finished'})
          else beginBattle()
        }}/>}
        {state.phase==='finished'&&<FinishedScreen state={state} onNext={nextDay} onMap={()=>nav('map')}/>}
      </>:<>
        <button className="back-link" onClick={()=>setView('game')}><ArrowLeft size={17}/> Back to adventure</button>
        {view==='map'?<>
          <Journey state={state}/>
          {confirmRestart?<div className="panel restart-confirm" role="alert">
            <p>Restarting clears your saved hero, rewards and journey progress on this device.</p>
            <div className="action-row"><button className="secondary" onClick={()=>setConfirmRestart(false)}>Cancel</button>
              <button className="secondary" onClick={()=>{setState({...initialState});setConfirmRestart(false);setView('game')}}>Confirm restart</button></div>
          </div>:<button className="back-link restart-link" onClick={()=>setConfirmRestart(true)}>Restart adventure</button>}
        </>:<Store state={state} onOutfit={buyOutfit} onPotion={buyPotion}/>}
      </>}
      <footer className="site-footer"><span><WandSparkles size={15}/> Progress saved on this device</span><span><Compass size={15}/> Day {state.day} of 21</span></footer>
    </main>
  </div>
}
