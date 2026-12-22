import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Cloud, Coins, Compass, Map, ShoppingBag, UserRound, Volume2, VolumeX, WandSparkles } from 'lucide-react'
import type { Session, User } from '@supabase/supabase-js'
import { Crest } from './components/Art'
import { AuthModal, type MigrationConflict } from './components/AuthModal'
import { Stepper } from './components/Shared'
import { HeroScreen, MissionScreen, DistractionScreen, FocusScreen, RewardScreen, FinishedScreen } from './components/Screens'
import { Journey, Store } from './components/Journey'
import { initialState, loadState, missions, potions, shopOutfits, STORAGE_KEY, type GameState, type Potion } from './game/data'
import type { Outfit } from './game/art'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { loadGuestSnapshot, saveGuestSnapshot } from './lib/guestSave'
import {
  fetchCloudState,
  formatActionError,
  getLocalOwner,
  hasMeaningfulProgress,
  invokeGameAction,
  invokeMigrateGuest,
  setLocalOwner,
  syncDayMissions,
  syncHeroProfile,
  type SyncStatus,
} from './lib/backend'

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

  const [user,setUser]=useState<User|null>(null)
  const [authOpen,setAuthOpen]=useState(false)
  const [authBusy,setAuthBusy]=useState(false)
  const [authMessage,setAuthMessage]=useState('')
  const [conflict,setConflict]=useState<MigrationConflict|null>(null)
  const [syncStatus,setSyncStatus]=useState<SyncStatus>('guest')
  const [syncError,setSyncError]=useState('')

  const stateRef=useRef(state)
  stateRef.current=state
  const userRef=useRef<User|null>(null)
  userRef.current=user
  const handledUserRef=useRef<string|null>(null)
  const pendingMissionSyncRef=useRef<Promise<unknown>>(Promise.resolve())
  const pendingBattleSyncRef=useRef<Promise<unknown>>(Promise.resolve())
  const claimingRef=useRef(false)
  const storeBusyRef=useRef(false)
  const actionBusyRef=useRef(false)

  useEffect(()=>{
    try {localStorage.setItem(STORAGE_KEY,JSON.stringify(state))} catch { /* Storage may be unavailable. */ }
    if(getLocalOwner()==='guest' && !userRef.current) saveGuestSnapshot(state)
  },[state])

  useEffect(()=>{window.scrollTo(0,0)},[state.phase,view])

  const hydrateSession=useCallback(async (session:Session|null)=>{
    if(!session?.user) {
      handledUserRef.current=null
      setUser(null)
      setSyncStatus('guest')
      if(getLocalOwner()!=='guest') {
        setLocalOwner('guest')
        setState(loadGuestSnapshot())
      }
      return
    }
    const nextUser=session.user
    setUser(nextUser)
    if(handledUserRef.current===nextUser.id) return
    handledUserRef.current=nextUser.id

    setSyncStatus('syncing')
    setSyncError('')
    const localSnapshot=loadState()
    const owner=getLocalOwner()
    if(owner==='guest') saveGuestSnapshot(localSnapshot)
    let remote:Awaited<ReturnType<typeof fetchCloudState>>
    try {
      remote=await fetchCloudState(nextUser.id,localSnapshot)
    } catch {
      setSyncStatus('error')
      setSyncError('Cloud sync unavailable. Your local save is still available.')
      handledUserRef.current=null
      return
    }
    if(remote.error) {
      setSyncStatus('error')
      setSyncError('Cloud sync unavailable: '+remote.error+'. Playing from local backup.')
      return
    }

    const guestHasProgress=owner==='guest'&&hasMeaningfulProgress(localSnapshot)
    if(guestHasProgress) {
      if(!remote.hasProgress) {
        const migrated=await invokeMigrateGuest(localSnapshot,false)
        if(migrated.ok) {
          const refreshed=await fetchCloudState(nextUser.id,localSnapshot)
          setLocalOwner(nextUser.id)
          setState(refreshed.error?localSnapshot:refreshed.state)
          setSyncStatus(refreshed.error?'error':'synced')
          if(refreshed.error) setSyncError('Progress was migrated, but the account save could not be refreshed. Your local backup was kept.')
          else setAuthMessage('Local guest progress migrated to your account.')
          return
        }
      }
      setConflict({
        userId:nextUser.id,
        email:nextUser.email??'Signed-in adventurer',
        localState:localSnapshot,
        remoteState:remote.state,
      })
      setSyncStatus('synced')
      return
    }

    setLocalOwner(nextUser.id)
    setState(remote.state)
    setSyncStatus('synced')
  },[])

  useEffect(()=>{
    if(!supabase) {
      if(getLocalOwner()!=='guest') {
        setLocalOwner('guest')
        setState(loadGuestSnapshot())
      }
      return
    }
    let active=true
    void supabase.auth.getSession().then(({data})=>{
      if(active) void hydrateSession(data.session)
    }).catch(()=>{if(active) setSyncError('Could not restore your account session. You can continue locally.')})
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(!active) return
      if(event==='SIGNED_OUT') {
        handledUserRef.current=null
        setUser(null)
        setConflict(null)
        setSyncStatus('guest')
        if(getLocalOwner()!=='guest') {
          setLocalOwner('guest')
          setState(loadGuestSnapshot())
        }
      } else if(session) {
        void hydrateSession(session)
      }
    })
    return ()=>{active=false;subscription.unsubscribe()}
  },[hydrateSession])

  const update=useCallback((patch:Partial<GameState>)=>{
    if(!userRef.current) setLocalOwner('guest')
    setState(s=>({...s,...patch}))
  },[])

  const go=(patch:Partial<GameState>)=>{if(sound) tone();update(patch)}

  const handleHeroContinue=()=>{
    const trimmed=state.name.trim()
    if(!trimmed) return
    go({name:trimmed,phase:'missions'})
    if(user) {
      setSyncStatus('syncing')
      void syncHeroProfile(user.id,{name:trimmed,skin:state.skin,outfit:state.outfit}).then(res=>{
        setSyncStatus(res.ok?'synced':'error')
        if(!res.ok) setSyncError(formatActionError(res.error))
      })
    }
  }

  const handleMissionsNext=()=>{
    go({phase:'distractions'})
  }

  const beginBattle=()=>{
    const next=state.selected.find(i=>!state.completed.includes(i))
    if(next===undefined) return
    if(user) {
      if(actionBusyRef.current) return
      actionBusyRef.current=true
      setSyncStatus('syncing')
      setSyncError('')
      const sync=syncDayMissions(user.id,state.day,state.selected,state.assignments)
      pendingMissionSyncRef.current=sync
      void sync.then(res=>{
        if(!res.ok) {
          setSyncStatus('error')
          setSyncError(formatActionError(res.error))
          return
        }
        setSyncStatus('synced')
        go({phase:'battle',active:next})
      }).catch(()=>{
        setSyncStatus('error')
        setSyncError('Could not save missions. Please try again.')
      }).finally(()=>{actionBusyRef.current=false})
      return
    }
    go({phase:'battle',active:next})
  }

  const win=useCallback((seconds:number)=>{
    const current=stateRef.current
    setState(s=>({...s,phase:'focus',lastTime:seconds,timerEnd:null,timerRemaining:1500,timerRunning:false,
      best:{...s.best,[s.active]:Math.min(s.best[s.active]??Infinity,seconds)}}))
    if(userRef.current) {
      setSyncStatus('syncing')
      const missionType=missions[current.active].name
      const day=current.day
      pendingBattleSyncRef.current=(async()=>{
        await pendingMissionSyncRef.current
        const res=await invokeGameAction({action:'record_battle',day,missionType,won:true,score:seconds})
        setSyncStatus(res.ok?'synced':'error')
        if(!res.ok) setSyncError(formatActionError(res.error))
      })()
    }
  },[])

  const lose=useCallback((score:number)=>{
    if(!userRef.current) return
    const current=stateRef.current
    const missionType=missions[current.active].name
    const day=current.day
    pendingBattleSyncRef.current=(async()=>{
      await pendingMissionSyncRef.current
      await invokeGameAction({action:'record_battle',day,missionType,won:false,score})
    })()
  },[])

  const complete=useCallback(()=>{
    const snapshot=stateRef.current
    if(snapshot.phase!=='focus' || snapshot.completed.includes(snapshot.active)) return

    if(!userRef.current) {
      setState(s=>{
        if(s.phase!=='focus' || s.completed.includes(s.active)) return s
        const completed=[...s.completed,s.active]
        const daysDone=completed.length===s.selected.length?[...new Set([...s.daysDone,s.day])]:s.daysDone
        return {...s,phase:'reward',completed,daysDone,xp:s.xp+40,coins:s.coins+20,timerRunning:false,timerEnd:null}
      })
      return
    }

    if(claimingRef.current) return
    claimingRef.current=true
    setSyncStatus('syncing')
    setSyncError('')

    void (async()=>{
      try {
        await pendingBattleSyncRef.current
        const res=await invokeGameAction<{xp:number;coins:number;dayCompleted:boolean}>({
          action:'claim_reward',
          day:snapshot.day,
          missionType:missions[snapshot.active].name,
        })

        if(!res.ok) {
          setSyncStatus('error')
          setSyncError(formatActionError(res.error))
          if(res.error==='duplicate_claim' && userRef.current) {
            const refreshed=await fetchCloudState(userRef.current.id,stateRef.current)
            if(!refreshed.error) setState(refreshed.state)
          }
          return
        }

        setState(s=>{
          const completed=s.completed.includes(s.active)?s.completed:[...s.completed,s.active]
          const daysDone=res.dayCompleted?[...new Set([...s.daysDone,s.day])]:s.daysDone
          return {
            ...s,
            phase:'reward',
            completed,
            daysDone,
            xp:res.xp,
            coins:res.coins,
            timerRunning:false,
            timerEnd:null,
          }
        })
        setSyncStatus('synced')
      } finally {
        claimingRef.current=false
      }
    })()
  },[])

  const nextDay=()=>{
    if(state.day>=21) return
    if(!user) {
      go({day:state.day+1,phase:'missions',selected:[],assignments:{},completed:[],active:0,
        timerEnd:null,timerRunning:false,timerRemaining:1500,lastTime:0})
      return
    }
    if(actionBusyRef.current) return
    actionBusyRef.current=true
    setSyncStatus('syncing')
    setSyncError('')
    void invokeGameAction<{currentDay:number}>({action:'advance_day'}).then(res=>{
      actionBusyRef.current=false
      if(!res.ok) {
        setSyncStatus('error')
        setSyncError(formatActionError(res.error))
        return
      }
      setSyncStatus('synced')
      go({day:res.currentDay,phase:'missions',selected:[],assignments:{},completed:[],active:0,
        timerEnd:null,timerRunning:false,timerRemaining:1500,lastTime:0})
    })
  }

  const buyOutfit=(outfit:Outfit)=>{
    if(!shopOutfits.includes(outfit)) return
    if(!user) {
      setState(s=>{
        if(s.owned.includes(outfit)) return {...s,outfit}
        if(s.coins<60) return s
        return {...s,coins:s.coins-60,outfit,owned:[...s.owned,outfit]}
      })
      if(sound) tone()
      return
    }

    if(storeBusyRef.current) return
    storeBusyRef.current=true
    setSyncStatus('syncing')
    setSyncError('')

    const alreadyOwned=state.owned.includes(outfit)
    const call=alreadyOwned
      ? invokeGameAction<{outfit:Outfit;coins?:number}>({action:'equip_outfit',outfit})
      : invokeGameAction<{coins?:number;outfit:Outfit}>({action:'purchase_item',itemId:'outfit:'+outfit})

    void call.then(res=>{
      storeBusyRef.current=false
      if(!res.ok) {
        setSyncStatus('error')
        setSyncError(formatActionError(res.error))
        return
      }
      setState(s=>({
        ...s,
        coins:typeof res.coins==='number'?res.coins:s.coins,
        outfit:res.outfit??outfit,
        owned:s.owned.includes(outfit)?s.owned:[...s.owned,outfit],
      }))
      setSyncStatus('synced')
      if(sound) tone()
    })
  }

  const buyPotion=(p:Potion)=>{
    const cost=potions.find(item=>item.name===p)!.cost
    if(!user) {
      setState(s=>{
        if(s.coins<cost) return s
        return {...s,coins:s.coins-cost,inventory:{...s.inventory,[p]:s.inventory[p]+1}}
      })
      if(sound) tone()
      return
    }

    if(storeBusyRef.current) return
    storeBusyRef.current=true
    setSyncStatus('syncing')
    setSyncError('')

    void invokeGameAction<{coins:number;quantity:number}>({action:'purchase_item',itemId:'potion:'+p}).then(res=>{
      storeBusyRef.current=false
      if(!res.ok) {
        setSyncStatus('error')
        setSyncError(formatActionError(res.error))
        return
      }
      setState(s=>({
        ...s,
        coins:res.coins,
        inventory:{...s.inventory,[p]:res.quantity},
      }))
      setSyncStatus('synced')
      if(sound) tone()
    })
  }

  const consume=(p:Potion)=>{
    setState(s=>({...s,inventory:{...s.inventory,[p]:Math.max(0,s.inventory[p]-1)}}))
    if(userRef.current) {
      void invokeGameAction<{quantity:number}>({action:'consume_potion',potion:p}).then(res=>{
        if(res.ok && typeof res.quantity==='number') {
          setState(s=>({...s,inventory:{...s.inventory,[p]:res.quantity}}))
        }
      })
    }
  }

  const handleRestart=()=>{
    if(!user) {
      setLocalOwner('guest')
      setState({...initialState})
      setConfirmRestart(false)
      setView('game')
      return
    }
    if(actionBusyRef.current) return
    actionBusyRef.current=true
    setSyncStatus('syncing')
    void invokeGameAction({action:'reset_adventure'}).then(res=>{
      actionBusyRef.current=false
      if(!res.ok) {
        setSyncStatus('error')
        setSyncError(formatActionError(res.error))
        return
      }
      setState({...initialState})
      setConfirmRestart(false)
      setView('game')
      setSyncStatus('synced')
    })
  }

  const handleSignIn=async(email:string,password:string)=>{
    if(!supabase) return
    setAuthBusy(true); setAuthMessage('')
    try {
      const {data,error}=await supabase.auth.signInWithPassword({email,password})
      if(error) { setAuthMessage(error.message); return }
      if(data.session) {
        await hydrateSession(data.session)
        setAuthOpen(false)
      }
    } catch {
      setAuthMessage('Sign in is unavailable. Please try again.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleSignUp=async(email:string,password:string)=>{
    if(!supabase) return
    setAuthBusy(true); setAuthMessage('')
    try {
      const {data,error}=await supabase.auth.signUp({email,password})
      if(error) { setAuthMessage(error.message); return }
      if(data.session) {
        await hydrateSession(data.session)
        setAuthOpen(false)
      } else {
        setAuthMessage('Account created. Check your email to confirm, then sign in.')
      }
    } catch {
      setAuthMessage('Account creation is unavailable. Please try again.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleSignOut=async()=>{
    if(!supabase) return
    setAuthBusy(true)
    try {
      const {error}=await supabase.auth.signOut()
      if(error) { setAuthMessage(error.message); return }
      handledUserRef.current=null
      setUser(null)
      setConflict(null)
      setLocalOwner('guest')
      setState(loadGuestSnapshot())
      setSyncStatus('guest')
      setAuthMessage('')
      setSyncError('')
      setAuthOpen(false)
      setView('game')
    } catch {
      setAuthMessage('Sign out is unavailable. Please try again.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleResolveConflict=async(choice:'keep_account'|'migrate_guest'|'stay_guest')=>{
    if(!conflict) return
    setAuthBusy(true); setAuthMessage('')
    try {
    if(choice==='stay_guest') {
      if(supabase) {
        const {error}=await supabase.auth.signOut()
        if(error) {setAuthMessage(error.message); return}
      }
      handledUserRef.current=null
      setUser(null)
      setLocalOwner('guest')
      setState(conflict.localState)
      setConflict(null)
      setSyncStatus('guest')
      setAuthBusy(false)
      setAuthOpen(false)
      return
    }
    if(choice==='keep_account') {
      setLocalOwner(conflict.userId)
      setState(conflict.remoteState)
      setConflict(null)
      setSyncStatus('synced')
      setAuthBusy(false)
      setAuthOpen(false)
      return
    }
    const res=await invokeMigrateGuest(conflict.localState,true)
    if(!res.ok) {
      setAuthMessage(formatActionError(res.error))
      setAuthBusy(false)
      return
    }
    const refreshed=await fetchCloudState(conflict.userId,conflict.localState)
    setLocalOwner(conflict.userId)
    setState(refreshed.error?conflict.localState:refreshed.state)
    setConflict(null)
    setSyncStatus(refreshed.error?'error':'synced')
    if(refreshed.error) setSyncError('The account save could not be refreshed. Your local backup was kept.')
    setAuthBusy(false)
    setAuthOpen(false)
    } catch {
      setAuthMessage('Could not finish the save selection. Please try again.')
    } finally {
      setAuthBusy(false)
    }
  }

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
          <button className="nav-button" aria-label={user?'Account':'Sign in'} disabled={state.phase==='battle'} onClick={()=>{setAuthMessage('');setAuthOpen(true)}}>
            {user?<Cloud size={18}/>:<UserRound size={18}/>}<span>{user?'Account':'Sign in'}</span>
          </button>
          <span className="nav-divider"/>
          <span className="coin-pill" title="Coins"><Coins size={17}/>{state.coins}</span>
          <button className="icon-button" aria-label={sound?'Mute sound':'Enable sound'} title={sound?'Mute sound':'Enable sound'} onClick={()=>{if(!sound) tone();setSound(!sound)}}>{sound?<Volume2 size={19}/>:<VolumeX size={19}/>}</button>
        </nav>
      </div>
    </header>
    <main className="main-wrap">
      {syncError&&<div className="panel sync-banner" role="status">
        <span>{syncError}</span>
        <button type="button" className="secondary" onClick={()=>setSyncError('')}>Dismiss</button>
      </div>}
      {view==='game'?<>
        <Stepper phase={state.phase}/>
        {state.phase==='hero'&&<HeroScreen state={state} update={update} onContinue={handleHeroContinue}/>}
        {state.phase==='missions'&&<MissionScreen state={state} update={update} onBack={()=>go({phase:'hero'})} onNext={handleMissionsNext}/>}
        {state.phase==='distractions'&&<DistractionScreen state={state} update={update} onBack={()=>state.completed.length?beginBattle():go({phase:'missions'})} onNext={beginBattle}/>}
        {state.phase==='battle'&&<Suspense fallback={<p className="muted">Preparing the arena…</p>}><BattleScreen state={state} onWin={win} onLose={lose} onLeave={()=>go({phase:'distractions'})} onConsume={consume}/></Suspense>}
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
            <p>Restarting clears your saved hero, rewards and journey progress{user?' in your account and on this device':' on this device'}.</p>
            <div className="action-row"><button className="secondary" onClick={()=>setConfirmRestart(false)}>Cancel</button>
              <button className="secondary" onClick={handleRestart}>Confirm restart</button></div>
          </div>:<button className="back-link restart-link" onClick={()=>setConfirmRestart(true)}>Restart adventure</button>}
        </>:<Store state={state} onOutfit={buyOutfit} onPotion={buyPotion}/>}
      </>}
      <footer className="site-footer">
        <span><WandSparkles size={15}/> {user?(syncStatus==='syncing'?'Syncing to cloud…':syncStatus==='error'?'Cloud sync error · local backup active':'Synced to account · local backup active'):'Guest mode · saved on this device'}</span>
        <span><Compass size={15}/> Day {state.day} of 21</span>
      </footer>
    </main>
    <AuthModal
      open={authOpen}
      configured={isSupabaseConfigured}
      user={user}
      conflict={conflict}
      busy={authBusy}
      message={authMessage}
      onClose={()=>setAuthOpen(false)}
      onSignIn={handleSignIn}
      onSignUp={handleSignUp}
      onSignOut={handleSignOut}
      onResolveConflict={handleResolveConflict}
    />
  </div>
}
