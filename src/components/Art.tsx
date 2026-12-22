import { useEffect, useId, useRef } from 'react'
import { paintEnemy, paintHero, paintWorld, type Outfit } from '../game/art'

export function Crest({ size = 46 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 2 42 8v16c0 10-9 17-18 22C15 41 6 34 6 24V8Z" fill="#322c42" stroke="#d8ad69" strokeWidth="2"/>
    <path d="M24 6 38 11v13c0 8-7 14-14 18-7-4-14-10-14-18V11Z" fill="#244d59" stroke="#8c795e"/>
    <path d="m24 8 4 16-4 8-4-8Z" fill="#e8c58b"/><path d="m24 8 1 16-1 8-4-8Z" fill="#fff0ba"/>
    <path d="m16 25 8-3 8 3-2 3-6-3-6 3Z" fill="#d7a45f"/><path d="M22 27h4v7h-4z" fill="#bb8854"/>
    <path d="m14 14 2 2-2 2-2-2Zm20 0 2 2-2 2-2-2Z" fill="#edc77d"/>
  </svg>
}

export function HeroSprite({ skin, outfit, size = 100 }: { skin: number; outfit: Outfit; size?: number }) {
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{ const c=ref.current?.getContext('2d'); if(c) { c.clearRect(0,0,32,40); paintHero(c,skin,outfit) } },[skin,outfit])
  return <canvas ref={ref} width={32} height={40} className="pixel" style={{width:size,height:size*1.25}} aria-label={outfit+' character'} />
}
export function EnemySprite({ index, size=100 }: { index:number; size?:number }) {
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{ const c=ref.current?.getContext('2d'); if(c) {c.clearRect(0,0,36,40);paintEnemy(c,index,1,2)} },[index])
  return <canvas ref={ref} width={36} height={40} className="pixel" style={{width:size,height:size*40/36}} aria-label="Distraction creature"/>
}
export function PotionArt({kind}:{kind:'Focus'|'Shield'|'Energy'}) {
  const id=useId().replace(/:/g,'')
  const colors={Focus:['#b5a1ff','#6644b8','#352766'],Shield:['#8ddfe1','#278b9a','#174e68'],Energy:['#ffb780','#d55b46','#783344']}[kind]
  return <svg className="potion-art" viewBox="0 0 80 96" aria-hidden="true">
    <defs>
      <linearGradient id={id+'liquid'} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor={colors[0]}/><stop offset=".55" stopColor={colors[1]}/><stop offset="1" stopColor={colors[2]}/>
      </linearGradient>
    </defs>
    <path d="M31 18h18v17c0 4 16 10 18 26 3 19-8 27-27 27S10 80 13 61c2-16 18-22 18-26Z" fill="#222238" stroke="#d1ac79" strokeWidth="2.5"/>
    <path d="M17 58c12-7 21 4 33-1 7-3 11-3 14-1 7 22-6 29-24 29S11 77 17 58Z" fill={'url(#'+id+'liquid)'}/>
    <path d="M33 21h14v14c0 6 13 12 15 20" fill="none" stroke="#b9d7dd" strokeOpacity=".6" strokeWidth="2"/>
    <path d="M22 51c-5 7-7 15-5 21" fill="none" stroke="#f5e9d7" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round"/>
    <path d="M29 13h22v9H29z" fill="#a77953" stroke="#e1b77c" strokeWidth="2"/>
    <path d="M32 9h16l2 5H30z" fill="#c49968" stroke="#e1b77c" strokeWidth="1.5"/>
    <path d="m40 60 3 6-3 7-3-7z" fill="#fff0c7" opacity=".9"/>
    <circle cx="51" cy="64" r="2" fill={colors[0]}/><circle cx="31" cy="74" r="1.5" fill={colors[0]}/>
  </svg>
}
export function WorldScene({skin=0,outfit='Wayfarer',world=0,hero=true}: {skin?:number;outfit?:Outfit;world?:number;hero?:boolean}) {
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const c=ref.current?.getContext('2d'); if(!c) return
    const backdrop=document.createElement('canvas')
    backdrop.width=400; backdrop.height=260
    const backdropContext=backdrop.getContext('2d')
    if(!backdropContext) return
    paintWorld(backdropContext,0,world)
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame=0, id=0, last=0
    const draw=(time:number)=>{
      if(time-last>85 || frame===0) {
        c.drawImage(backdrop,0,0)
        if(!motion.matches) {
          for(let i=0;i<12;i++) {
            const x=25+(i*47)%350+Math.sin(frame/18+i)*3
            const y=146+(i*29)%75+Math.cos(frame/15+i)*2
            c.fillStyle=i%2?'#f5d997':'#d9b9de'
            c.globalAlpha=.5+Math.sin(frame/9+i)*.3
            c.fillRect(Math.round(x),Math.round(y),2,2)
          }
          c.globalAlpha=1
        }
        if(hero) paintHero(c,skin,outfit,173,147+Math.round(Math.sin(frame/12)),1.75)
        frame++; last=time
      }
      if(!motion.matches) id=requestAnimationFrame(draw)
    }
    const onMotionChange=()=>{
      cancelAnimationFrame(id); frame=0; last=0
      id=requestAnimationFrame(draw)
    }
    id=requestAnimationFrame(draw)
    motion.addEventListener('change',onMotionChange)
    return ()=>{cancelAnimationFrame(id); motion.removeEventListener('change',onMotionChange)}
  },[skin,outfit,world,hero])
  return <canvas ref={ref} width={400} height={260} className="world-canvas pixel" aria-label="Pixel art fantasy valley with a castle and a hero"/>
}
