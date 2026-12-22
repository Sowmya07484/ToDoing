import { Check, Coins, Lock, Map, Shield, Sparkles, Zap, FlaskConical } from 'lucide-react'
import { HeroSprite, PotionArt, WorldScene } from './Art'
import { Heading } from './Shared'
import { passes, potions, shopOutfits, worlds, type GameState, type Potion } from '../game/data'
import type { Outfit } from '../game/art'

export function Journey({state}:{state:GameState}) {
  return <>
    <Heading eyebrow="Adventure atlas" title="Journey map">Explore the 21 days ahead across three worlds.</Heading>
    <div className="world-grid">{worlds.map((world,w)=><div className={'panel world-card world-'+w} key={world}>
      <div className="world-art"><WorldScene world={w} hero={false}/></div>
      <div className="world-info"><span className="eyebrow">World 0{w+1}</span><h2>{world}</h2>
        <div className="checkpoints">{Array.from({length:7},(_,n)=>{
          const day=w*7+n+1, done=state.daysDone.includes(day), current=day===state.day&&!done
          const status=done?'Completed':current?'Current':'Locked'
          return <div key={day} className={'checkpoint '+(done?'completed':current?'current':'locked')} title={'Day '+day+' · '+status} aria-label={'Day '+day+', '+status}>
            {done?<Check size={14}/>:current?<span className="current-dot"/>:<Lock size={12}/>}<span>{day}</span>
          </div>
        })}</div>
      </div>
    </div>)}</div>
    <div className="subheading"><Map size={20}/><h2>Journey passes</h2></div>
    <div className="pass-grid">{passes.map(p=><div className="panel pass" key={p.name}>
      <span className="panel-icon">{state.daysDone.includes(p.day)?<Check size={18}/>:<Lock size={18}/>}</span>
      <div><strong>{p.name}</strong><p>{state.daysDone.includes(p.day)?'Earned':'Complete day '+p.day}</p></div>
    </div>)}</div>
  </>
}
export function Store({state,onOutfit,onPotion}:{state:GameState;onOutfit:(o:Outfit)=>void;onPotion:(p:Potion)=>void}) {
  const potionIcons=[Sparkles,Shield,Zap]
  return <>
    <Heading eyebrow="Merchant's hall" title="Adventure store">Spend coins earned from commitments on outfits and battle potions.</Heading>
    <div className="store-balance"><Coins size={18}/> {state.coins} coins</div>
    <div className="subheading"><Shield size={20}/><h2>Outfits</h2></div>
    <div className="shop-grid">{shopOutfits.map(outfit=><div className="panel shop-card" key={outfit}>
      <div className={'shop-art outfit-art outfit-'+outfit.toLowerCase()}><HeroSprite skin={state.skin} outfit={outfit} size={66}/></div><h3>{outfit}</h3>
      <button className="secondary" disabled={state.outfit===outfit || (!state.owned.includes(outfit)&&state.coins<60)} onClick={()=>onOutfit(outfit)}>
        {state.outfit===outfit?'Equipped':state.owned.includes(outfit)?'Equip':'Buy · 60 coins'}</button>
    </div>)}</div>
    <div className="subheading"><FlaskConical size={20}/><h2>Potions</h2></div>
    <div className="shop-grid">{potions.map((p,i)=>{
      const Icon=potionIcons[i]
      return <div className="panel shop-card" key={p.name}><div className={'shop-art potion-'+p.name.toLowerCase()}><PotionArt kind={p.name}/></div><h3><Icon size={16}/> {p.name} potion</h3>
        <p>{p.description}</p><span className="muted">Owned: {state.inventory[p.name]}</span>
        <button className="secondary" disabled={state.coins<p.cost} onClick={()=>onPotion(p.name)}>Buy · {p.cost} coins</button></div>
    })}</div>
  </>
}
