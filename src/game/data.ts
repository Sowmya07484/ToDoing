import type { Outfit } from './art'

export const missions = [
  {name:'Studying', icon:'book', enemy:'Deadline Wisp', verb:'Cast insight', sequence:[0,1,2,3,0,2,1,3]},
  {name:'Hackathon', icon:'flag', enemy:'Chaos Sprite', verb:'Channel momentum', sequence:[1,1,0,3,2,0,2,3]},
  {name:'Coding', icon:'code', enemy:'Bugling', verb:'Strike with logic', sequence:[3,0,3,1,2,1,0,2]},
  {name:'Exercise', icon:'bolt', enemy:'Fatigue Beast', verb:'Unleash stamina', sequence:[2,3,2,0,1,3,1,0]},
  {name:'Singing', icon:'music', enemy:'Discord Imp', verb:'Sing in harmony', sequence:[0,0,1,2,3,2,1,3]},
  {name:'Dancing', icon:'dance', enemy:'Rhythm Gremlin', verb:'Move to the rhythm', sequence:[1,2,3,0,2,0,3,1]},
  {name:'Reading', icon:'scroll', enemy:'Page Moth', verb:'Reveal the rune', sequence:[3,2,1,0,3,1,2,0]},
  {name:'Chess', icon:'chess', enemy:'Checkmate Shade', verb:'Make your move', sequence:[2,0,1,3,1,0,3,2]},
] as const
export const distractions = ['Instagram','Netflix/TV','Friends/Messages','Procrastination','Household Chores','Family Arguments','Unexpected Plans'] as const
export const starterOutfits: Outfit[] = ['Wayfarer','Moonweaver','Emberguard']
export const shopOutfits: Outfit[] = ['Verdant','Astral','Rosecrest']
export const potions = [
  {name:'Focus', cost:30, description:'Doubles the time before enemy attacks for this battle.'},
  {name:'Shield', cost:25, description:'Blocks the next enemy attack in battle.'},
  {name:'Energy', cost:35, description:'Restores one heart in battle, up to three.'},
] as const
export type Potion = typeof potions[number]['name']
export const directions = ['↑','→','↓','←']
export const directionNames = ['Up','Right','Down','Left']
export const worlds = ['Whispering Vale','Frostbound Reach','Astral Highlands']
export const passes = [
  {name:'Wayfarer Pass', day:1}, {name:'Grove Pass', day:5},
  {name:'Frost Pass', day:9}, {name:'Summit Pass', day:14}, {name:'Legend Pass', day:21},
]
export type Phase = 'hero'|'missions'|'distractions'|'battle'|'focus'|'reward'|'finished'
export type GameState = {
  version: 1; phase: Phase; name:string; skin:number; outfit:Outfit; day:number
  selected:number[]; assignments:Record<number,number>; completed:number[]; active:number
  xp:number; coins:number; owned:Outfit[]; inventory:Record<Potion,number>
  best:Record<string,number>; timerEnd:number|null; timerRemaining:number; timerRunning:boolean
  lastTime:number; daysDone:number[]
}
export const initialState: GameState = {
  version:1,phase:'hero',name:'',skin:0,outfit:'Wayfarer',day:1,
  selected:[],assignments:{},completed:[],active:0,xp:0,coins:0,
  owned:[...starterOutfits],inventory:{Focus:0,Shield:0,Energy:0},best:{},
  timerEnd:null,timerRemaining:25*60,timerRunning:false,lastTime:0,daysDone:[],
}
export const STORAGE_KEY='todoing-adventure-v1'
export function loadState(): GameState {
  try {
    const raw=localStorage.getItem(STORAGE_KEY)
    if(raw) {
      const saved=JSON.parse(raw)
      if(saved.version===1 && Array.isArray(saved.selected) && Array.isArray(saved.owned))
        return {...initialState,...saved}
    }
  } catch { /* Start fresh when storage is unavailable or invalid. */ }
  return {...initialState}
}
export const formatTime=(seconds:number)=>{
  const s=Math.max(0,Math.ceil(seconds))
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
