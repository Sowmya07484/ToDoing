export type Outfit = 'Wayfarer' | 'Moonweaver' | 'Emberguard' | 'Verdant' | 'Astral' | 'Rosecrest'
export const skins = ['#f2c39b', '#bd805a', '#80513d']
export const outfits: Record<Outfit, [string, string, string]> = {
  Wayfarer: ['#387f98', '#70c0c5', '#d5ab63'],
  Moonweaver: ['#7353a4', '#b69be4', '#e5c387'],
  Emberguard: ['#a34d4a', '#e58b61', '#e7ba70'],
  Verdant: ['#447d53', '#96c777', '#d9b871'],
  Astral: ['#40569a', '#83a4e6', '#dfc5ff'],
  Rosecrest: ['#9c507d', '#e69caf', '#f2cc84'],
}

function random(seed: number) {
  let n = seed
  return () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296 }
}
type Ctx = CanvasRenderingContext2D
function rect(c: Ctx, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}
function poly(c: Ctx, color: string, points: number[][]) {
  c.fillStyle = color; c.beginPath()
  points.forEach(([x,y], i) => i ? c.lineTo(Math.round(x), Math.round(y)) : c.moveTo(Math.round(x), Math.round(y)))
  c.closePath(); c.fill()
}
function disc(c: Ctx, color: string, x: number, y: number, r: number) {
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r*r-dy*dy))
    rect(c,color,x-dx,y+dy,dx*2+1,1)
  }
}
const skyPalettes = [
  ['#27284f','#3d3569','#604579','#92618a','#c98291','#e9a783'],
  ['#192d4c','#264361','#36617a','#518097','#82a4ac','#b7bdb4'],
  ['#292447','#473363','#674570','#94617e','#c2868c','#e3a482'],
]
const skyRows = skyPalettes.map(palette => Array.from({length:140},(_,y)=>{
  const position=Math.min(palette.length-1,y/139*(palette.length-1))
  const index=Math.min(palette.length-2,Math.floor(position)), t=position-index
  const a=parseInt(palette[index].slice(1),16), b=parseInt(palette[index+1].slice(1),16)
  const channel=(shift:number)=>Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t)
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`
}))
function pine(c: Ctx, x: number, y: number, h: number, dark: string, mid: string, light: string) {
  rect(c,'#493b40',x-1,y-h/3,3,h/3+3)
  for (let i=0;i<4;i++) {
    const top=y-h+i*h*.19, bottom=top+h*.43, w=h*(.11+i*.052)
    poly(c,dark,[[x,top],[x+w,bottom],[x-w,bottom]])
    poly(c,mid,[[x,top],[x+1,bottom-2],[x-w,bottom]])
    rect(c,light,x-w*.48, bottom-3,Math.max(2,w*.48),1)
  }
}
/** A small, original pixel landscape, drawn at a fixed logical resolution. */
export function paintWorld(c: Ctx, tick = 0, world = 0) {
  const r=random(2317+world*91)
  const sky=skyRows[world % 3]
  for(let y=0;y<sky.length;y++) rect(c,sky[y],0,y,400,1)
  for(let i=0;i<100;i++) {
    const x=Math.floor(r()*400), y=Math.floor(r()*83)
    if(r()>.4) rect(c, i%4===0 && Math.floor(tick/20)%2 ? '#a88bac' : '#c4a6bb',x,y,i%9===0?2:1,1)
  }
  disc(c,'#a87091',94,63,24); disc(c,'#efae9a',94,63,20); disc(c,'#f9d7ab',94,62,17)
  rect(c,'#e7a596',76,66,36,2); rect(c,'#efb59d',84,71,25,2)
  for (let i=0;i<13;i++) {
    const x=r()*400,y=25+r()*60,w=10+r()*32
    rect(c,'#81567e',x,y,w,2)
    rect(c,'#a76e8b',x+3,y-2,w*.75,2)
    rect(c,'#ad778f',x+w*.23,y-4,w*.42,2)
    if(i%3===0) rect(c,'#bd8492',x+w*.34,y-5,w*.23,1)
  }
  poly(c,'#66547e',[[0,112],[0,87],[23,67],[40,78],[65,54],[86,79],[114,64],[139,87],[166,65],[194,84],[220,59],[249,81],[276,62],[309,80],[341,53],[369,78],[400,66],[400,120]])
  if(world===1) {
    for(const [x,y] of [[65,54],[166,65],[220,59],[276,62],[341,53]])
      poly(c,'#c1c7d0',[[x-11,y+11],[x,y],[x+11,y+11],[x+3,y+7],[x,y+10],[x-4,y+6]])
  }
  if(world===2) {
    for(const [x,y] of [[42,27],[155,39],[244,23],[329,38],[372,17]]) {
      rect(c,'#f2d0a5',x-2,y,5,1); rect(c,'#f2d0a5',x,y-2,1,5)
    }
  }
  poly(c,'#907394',[[32,82],[65,54],[86,79],[69,70],[62,75],[57,68]])
  poly(c,'#a0809a',[[195,83],[220,59],[244,80],[224,73],[216,70]])
  // Sunlit facets break up the distant ridgeline.
  for(const [x,y] of [[23,67],[65,54],[114,64],[166,65],[220,59],[276,62],[341,53]]) {
    poly(c,'#806b89',[[x,y+2],[x-3,y+12],[x-14,y+24],[x-8,y+13]])
    poly(c,'#715d7e',[[x+3,y+5],[x+15,y+18],[x+22,y+25],[x+9,y+17]])
    rect(c,'#b48b9e',x-2,y+4,3,1)
  }
  poly(c,'#4b506e',[[0,116],[0,99],[32,87],[53,99],[91,81],[117,94],[149,78],[178,98],[211,82],[239,99],[268,81],[296,91],[333,74],[367,98],[400,82],[400,125]])
  poly(c,'#37546a',[[0,133],[0,108],[26,102],[56,110],[92,95],[126,105],[157,97],[196,109],[229,99],[258,111],[297,96],[324,103],[359,91],[400,104],[400,145]])
  for(let i=0;i<90;i++) {
    const x=r()*400, y=111+r()*18, h=4+r()*10
    pine(c,x,y,h,'#304d60','#395c6c','#496978')
  }
  // Castle on a distant ridge
  poly(c,'#3a625e',[[221,128],[242,111],[268,104],[305,109],[333,124],[340,141]])
  const tower=(x:number,y:number,w:number,h:number) => {
    rect(c,'#514762',x-2,y,w+4,h)
    rect(c,'#aa8292',x,y,w,h)
    rect(c,'#c99d9e',x,y,Math.max(2,w*.3),h)
    poly(c,'#563e66',[[x-4,y],[x+w/2,y-12],[x+w+4,y]])
    poly(c,'#96617d',[[x-3,y-1],[x+w/2,y-12],[x+w/2,y-1]])
    rect(c,'#f6c486',x+w/2-1,y+5,2,4)
  }
  rect(c,'#6b536e',257,96,43,18); rect(c,'#b98e99',259,96,39,15)
  for(let x=259;x<298;x+=6) rect(c,'#c99d9e',x,93,3,4)
  tower(252,91,10,23); tower(291,89,10,25); tower(272,84,12,28)
  rect(c,'#e3b294',277,69,1,5); rect(c,'#e29a75',278,69,7,3)
  for(const x of [261,265,287,290]) rect(c,'#72566f',x,101,2,5)
  rect(c,'#69536b',274,98,7,14); rect(c,'#f0b27e',276,100,3,6)
  rect(c,'#e8b98f',252,98,3,1); rect(c,'#e8b98f',292,96,3,1)
  poly(c,'#4a7467',[[0,133],[33,122],[65,128],[96,119],[126,125],[156,115],[187,124],[217,118],[242,125],[270,115],[310,124],[347,115],[400,123],[400,260],[0,260]])
  poly(c,'#5e896f',[[0,151],[30,137],[60,143],[102,130],[145,140],[175,127],[213,135],[246,130],[276,135],[310,126],[348,134],[400,123],[400,260],[0,260]])
  poly(c,'#729577',[[0,168],[38,149],[79,156],[125,142],[162,151],[196,138],[224,145],[256,142],[300,147],[345,137],[400,145],[400,260],[0,260]])
  poly(c,'#a49b79',[[274,118],[278,121],[263,130],[242,135],[229,144],[215,150],[212,148],[224,141],[239,132],[258,128]])
  poly(c,'#b7a47f',[[273,119],[274,121],[259,129],[238,135],[226,143],[216,147],[227,139],[241,132]])
  // River winds through the valley
  const river=[[242,128],[234,135],[239,141],[222,150],[193,156],[174,164],[181,171],[207,178],[197,186],[157,192],[125,205],[106,220],[73,239],[52,260],[0,260],[42,232],[77,209],[99,195],[141,183],[163,178],[146,171],[144,164],[166,153],[201,145],[225,139]]
  poly(c,'#a6b4a0',river.map(([x,y])=>[x+3,y+2]))
  poly(c,'#558f9a',river)
  for(let i=0;i<45;i++) {
    const y=142+r()*115, x= y<160 ? 222-(y-142)*2+r()*9 : y<183 ? 151+r()*20 : 92-(y-200)*1.3+r()*25
    rect(c,'#8ab4b1',x+Math.sin(tick/25+i)*2,y,2+r()*7,1)
  }
  // Distant groves and meadow flecks
  for(let i=0;i<400;i++) {
    const x=r()*400,y=133+r()*127
    if((x>135&&x<245&&y<200)||(x>50&&x<160&&y>=200)) continue
    rect(c,['#87a47c','#486f5f','#a7ad81','#68896c'][i%4],x,y,1+r()*3,1)
    if(i%13===0) {rect(c,'#e4bd8d',x,y-2,2,2);rect(c,'#a8a077',x,y,1,2)}
  }
  // A riverside hamlet and a little stone crossing
  const cottage=(x:number,y:number,s:number)=>{
    rect(c,'#41434a',x,y,s,7)
    rect(c,'#b28b70',x+1,y+1,s-2,5)
    poly(c,'#634657',[[x-2,y+1],[x+s/2,y-6],[x+s+2,y+1]])
    poly(c,'#a16b63',[[x-1,y],[x+s/2,y-6],[x+s/2+1,y]])
    rect(c,'#f4ce87',x+3,y+3,2,2)
    rect(c,'#604953',x+s-5,y+3,2,4)
  }
  cottage(282,139,12); cottage(296,142,10); cottage(272,145,9)
  for(const [x,y] of [[280,150],[308,149],[269,151],[152,174],[197,175]]) {
    rect(c,'#544b4a',x,y-5,1,6); rect(c,'#e3b472',x-1,y-7,3,3)
    rect(c,'#f8dca1',x,y-7,1,2)
  }
  poly(c,'#53575b',[[150,171],[159,166],[194,170],[199,174],[194,178],[156,176]])
  poly(c,'#a19a85',[[150,169],[160,165],[194,169],[198,172],[193,174],[157,173]])
  for(let x=158;x<195;x+=5) rect(c,'#74776e',x,169+(x-158)/12,1,3)
  rect(c,'#c2ac91',151,168,4,3); rect(c,'#c2ac91',193,170,4,3)
  for(let i=0;i<32;i++) {
    const x=i<16?r()*90:310+r()*90, y=142+r()*58
    pine(c,x,y,12+r()*21,'#294d4d','#38665a','#63846a')
  }
  // Hero's stone overlook
  poly(c,'#414b52',[[143,223],[166,211],[210,207],[248,214],[263,226],[248,244],[212,252],[166,246]])
  poly(c,'#626665',[[143,223],[167,216],[214,211],[256,221],[246,235],[214,242],[167,238]])
  poly(c,'#8b9370',[[142,222],[164,211],[207,205],[243,211],[262,222],[239,231],[200,235],[160,231]])
  poly(c,'#71966d',[[146,220],[166,210],[208,206],[244,212],[256,220],[236,227],[199,230],[162,226]])
  for(let i=0;i<28;i++) rect(c,'#9bb180',154+r()*92,214+r()*13,2,1)
  for(let i=0;i<12;i++) {
    const x=151+i*8
    rect(c,'#74736a',x,232+Math.sin(i)*3,5,2)
    rect(c,'#343f48',x+2,237+Math.sin(i)*3,1,4)
  }
  disc(c,'#4e715e',202,219,9)
  // Foreground framing
  for(let i=0;i<11;i++) pine(c,i*9-14,250+r()*20,38+r()*42,'#203d43','#2b514b','#466757')
  for(let i=0;i<12;i++) pine(c,312+i*9,253+r()*18,35+r()*47,'#203d43','#2b514b','#466757')
  poly(c,'#263f40',[[0,250],[30,244],[61,251],[91,247],[122,257],[150,260],[0,260]])
  poly(c,'#263f40',[[270,260],[298,249],[332,252],[360,242],[400,248],[400,260]])
  // Clusters of small flowers in the foreground.
  for(const [cx,cy] of [[24,238],[62,244],[112,230],[287,239],[326,237],[373,230]]) {
    for(let i=0;i<7;i++) {
      const x=cx+r()*12,y=cy+r()*6
      rect(c,'#395f51',x,y,1,4)
      rect(c,i%2?'#d5a3ae':'#e9c285',x-1,y-1,3,2)
      rect(c,'#f4d9a1',x,y-1,1,1)
    }
  }
  for(let i=0;i<20;i++) {
    const x=r()*400,y=145+r()*100
    if(i%3===0) rect(c,'#edc789',x,y+Math.sin(tick/12+i)*2,1,1)
  }
  if(world===1) {
    for(let i=0;i<65;i++) rect(c,'#b6c3ba',r()*400,128+r()*130,1+r()*3,1)
  }
}

/** Draws a 32 by 40 pixel character. */
export function paintHero(c: Ctx, skin: number, outfit: Outfit, x=0, y=0, scale=1) {
  c.save(); c.translate(x,y); c.scale(scale,scale)
  const [base,light,trim]=outfits[outfit], face=skins[skin] || skins[0]
  const R=(color:string,a:number,b:number,w:number,h:number)=>rect(c,color,a,b,w,h)
  poly(c,'#303047',[[9,18],[4,22],[1,34],[10,32],[14,23]])
  poly(c,base,[[9,19],[5,23],[2,32],[9,30],[13,22]])
  R(light,4,27,3,2)
  R('#29273a',8,31,7,7); R('#29273a',18,31,7,7)
  R('#51404a',8,34,7,4); R('#51404a',18,34,8,4)
  R('#b28a67',8,34,6,1); R('#b28a67',19,34,6,1)
  R('#313047',5,18,5,14); R(base,4,20,6,12); R(light,5,21,2,8)
  R('#313047',23,18,5,14); R(base,23,20,5,11)
  R(face,5,29,4,4); R(face,24,29,4,4)
  R('#302d42',9,18,15,16); R(base,10,19,13,13); R(light,11,20,4,9)
  R(trim,10,29,13,3); R('#674a46',15,29,4,3); R(trim,16,29,2,2)
  R('#302b3b',7,5,19,14); R('#513346',6,7,21,9)
  R('#654151',8,3,16,7); R('#654151',5,6,8,6)
  R('#89555c',9,4,10,3); R('#a96d66',10,4,5,2)
  R(face,9,10,15,9); R(face,11,18,11,3)
  R('#513346',7,9,5,7); R('#654151',11,8,5,4); R('#654151',15,7,4,4); R('#513346',23,9,3,7)
  R('#302b3b',12,13,2,3); R('#302b3b',20,13,2,3)
  R('#fff0d4',12,13,1,1); R('#fff0d4',20,13,1,1)
  R('#c77f73',15,17,4,1); R('#e6a28b',10,16,2,1)
  R(trim,10,20,3,2); R(trim,20,20,3,2); R(trim,16,21,3,3)
  R(trim,13,23,1,5); R(light,20,24,2,3)
  R('#89555c',6,8,2,5); R('#a96d66',15,4,4,2)
  c.restore()
}
export function paintEnemy(c: Ctx, index: number, x=0, y=0, scale=1) {
  c.save(); c.translate(x,y); c.scale(scale,scale)
  const colors=['#7862a0','#b56c57','#538d97','#a65e86','#6d9767','#b17b51','#667fb0','#8873ae']
  const color=colors[index%8]
  if(index%4===0) {rect(c,'#d9ad80',17,1,2,7);rect(c,'#f5d799',16,0,4,3)}
  if(index%4===1) {
    poly(c,'#8d647f',[[7,17],[0,10],[1,22],[7,26]])
    poly(c,'#8d647f',[[26,17],[35,10],[34,22],[28,26]])
  }
  if(index%4===2) {
    poly(c,'#d3ab72',[[8,11],[11,3],[15,11]])
    poly(c,'#d3ab72',[[22,11],[27,2],[28,14]])
  }
  poly(c,'#302b43',[[3,25],[5,14],[10,10],[8,3],[15,8],[23,8],[29,3],[28,13],[32,21],[31,30],[26,34],[7,34],[2,30]])
  poly(c,color,[[5,24],[7,16],[12,12],[11,7],[16,11],[23,11],[27,8],[26,15],[30,22],[28,29],[23,32],[9,31],[5,28]])
  rect(c,'#b7a5c3',9,16,5,2); rect(c,'#cbb8cb',11,14,4,2)
  rect(c,'#302b43',10,20,4,5); rect(c,'#302b43',22,20,4,5)
  rect(c,'#fff0d6',10,20,2,2); rect(c,'#fff0d6',22,20,2,2)
  rect(c,'#44304a',16,27,5,2); rect(c,'#e5a0a0',7,26,3,2)
  if(index%4===3) {rect(c,'#e7c787',15,12,5,2);rect(c,'#f5dda2',17,10,1,3)}
  c.restore()
}
