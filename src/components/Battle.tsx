import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import Phaser from 'phaser'
import { paintEnemy, paintHero, paintWorld, type Outfit } from '../game/art'
import { directionNames, missions, type Potion } from '../game/data'

export type BattleStatus = { hp:number; hits:number; target:number; elapsed:number; remaining:number; shield:boolean; focused:boolean }
export type BattleHandle = { press:(direction:number)=>void; potion:(potion:Potion)=>boolean }
type Props = {
  mission:number; skin:number; outfit:Outfit; world:number
  onStatus:(status:BattleStatus)=>void; onWin:(seconds:number)=>void; onLose:()=>void
}

export const Battle = forwardRef<BattleHandle, Props>(function Battle(props, ref) {
  const host=useRef<HTMLDivElement>(null)
  const callbacks=useRef(props)
  callbacks.current=props
  const bridge=useRef<BattleHandle|null>(null)
  useImperativeHandle(ref,()=>({
    press:(d)=>bridge.current?.press(d),
    potion:(p)=>bridge.current?.potion(p) ?? false,
  }),[])
  const {mission,skin,outfit,world}=props
  useEffect(()=>{
    if(!host.current) return
    const sequence=missions[mission].sequence
    class Arena extends Phaser.Scene {
      hp=3; hits=0; ended=false; shield=false; focused=false
      started=0; attackAt=0; lastReport=0
      hero!:Phaser.GameObjects.Image
      enemy!:Phaser.GameObjects.Image
      create() {
        const canvasTexture=(key:string,w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void)=>{
          const tex=this.textures.createCanvas(key,w,h)!
          draw(tex.context); tex.refresh()
        }
        canvasTexture('valley',400,260,c=>paintWorld(c,0,world))
        canvasTexture('hero',32,40,c=>paintHero(c,skin,outfit))
        canvasTexture('enemy',36,40,c=>paintEnemy(c,mission,1,2))
        this.add.image(400,210,'valley').setDisplaySize(800,420)
        this.add.ellipse(186,345,105,20,0x24283a,.35)
        this.add.ellipse(604,345,105,20,0x24283a,.35)
        this.hero=this.add.image(186,275,'hero').setScale(4)
        this.enemy=this.add.image(604,272,'enemy').setScale(4)
        this.tweens.add({targets:this.enemy,y:264,duration:850,yoyo:true,repeat:-1,ease:'Sine.easeInOut'})
        this.tweens.add({targets:this.hero,y:271,duration:700,yoyo:true,repeat:-1,ease:'Sine.easeInOut'})
        this.started=this.time.now; this.attackAt=this.started+5000
        const report=()=>{
          const now=this.time.now
          callbacks.current.onStatus({hp:this.hp,hits:this.hits,target:sequence[this.hits] ?? 0,
            elapsed:(now-this.started)/1000,remaining:Math.max(0,(this.attackAt-now)/1000),
            shield:this.shield,focused:this.focused})
        }
        const flash=(color:number,x:number)=>{
          const ring=this.add.circle(x,260,12,color,.7)
          this.tweens.add({targets:ring,scale:5,alpha:0,duration:350,onComplete:()=>ring.destroy()})
        }
        const press=(direction:number)=>{
          if(this.ended) return
          if(direction===sequence[this.hits]) {
            this.hits++; this.attackAt=this.time.now+(this.focused?10000:5000)
            flash(0xffdc8a,600)
            this.enemy.setTint(0xffddaa); this.time.delayedCall(180,()=>this.enemy.clearTint())
            if(this.hits===sequence.length) {
              this.ended=true; report()
              callbacks.current.onWin(Math.max(1,Math.ceil((this.time.now-this.started)/1000)))
              return
            }
          } else { this.damage(flash) }
          report()
        }
        bridge.current={press,potion:(p)=>{
          if(this.ended) return false
          if(p==='Focus') { if(this.focused) return false; this.focused=true; this.attackAt=this.time.now+10000 }
          if(p==='Shield') { if(this.shield) return false; this.shield=true }
          if(p==='Energy') { if(this.hp>=3) return false; this.hp++ }
          report(); return true
        }}
        const keys:Record<string,number>={ArrowUp:0,w:0,ArrowRight:1,d:1,ArrowDown:2,s:2,ArrowLeft:3,a:3}
        this.input.keyboard?.on('keydown',(event:KeyboardEvent)=>{
          const key=event.key.length===1?event.key.toLowerCase():event.key
          if(key in keys && !event.repeat) { event.preventDefault(); press(keys[key]) }
        })
        this.data.set('report',report); this.data.set('flash',flash)
        report()
      }
      damage(flash:(color:number,x:number)=>void) {
        if(this.shield) this.shield=false
        else this.hp--
        this.attackAt=this.time.now+(this.focused?10000:5000)
        flash(0xf37776,186)
        this.hero.setTint(0xff9999); this.time.delayedCall(180,()=>this.hero.clearTint())
        if(this.hp<=0) { this.ended=true; this.data.get('report')?.(); callbacks.current.onLose() }
      }
      update(time:number) {
        if(this.ended || !this.data.get('report')) return
        if(time>=this.attackAt) this.damage(this.data.get('flash'))
        if(time-this.lastReport>100) { this.lastReport=time; this.data.get('report')() }
      }
    }
    const game=new Phaser.Game({
      type:Phaser.AUTO, parent:host.current, width:800,height:420,
      backgroundColor:'#24243c', pixelArt:true, scene:Arena,
      scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},
      audio:{noAudio:true},
    })
    return ()=>{ bridge.current=null; game.destroy(true) }
  },[mission,skin,outfit,world])
  return <div ref={host} className="battle-canvas" aria-label={missions[mission].enemy+' arena'} />
})

export function DirectionPad({target, onPress}:{target:number;onPress:(d:number)=>void}) {
  return <div className="direction-pad">
    {[0,1,2,3].map(d=><button key={d} className={target===d?'direction active':'direction'} onClick={()=>onPress(d)} aria-label={directionNames[d]}>
      {['↑','→','↓','←'][d]}
    </button>)}
  </div>
}
