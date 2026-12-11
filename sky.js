const root=document.documentElement
const toggle=document.querySelector('#lang')
const links=[...document.querySelectorAll('nav a')]
const panels=links.map(link=>document.querySelector(link.hash))
const header=document.querySelector('header')
function current(){
 const edge=header.offsetHeight+innerHeight*.25
 return panels.filter(p=>p.getBoundingClientRect().top<=edge).pop()||panels[0]
}
const cue=document.querySelector('.cue')
function highlight(){
 const active=current()
 const next=panels[panels.indexOf(active)+1]
 cue.hidden=!next
 if(next && cue.hash!=='#'+next.id) cue.href='#'+next.id
 for(const link of links){
  if(link.hash==='#'+active.id) link.setAttribute('aria-current','location')
  else link.removeAttribute('aria-current')
 }
}
function language(en){
 root.lang=en?'en':'pt-BR'
 toggle.setAttribute('aria-checked',String(en))
 toggle.setAttribute('aria-label',en?'Language: English':'Idioma: inglês')
 document.querySelector('meta[name=description]').content=en?'N.O.V.A. — Independent research into perception, memory and technology.':'N.O.V.A. — Pesquisa independente sobre percepção, memória e tecnologia.'
}
try{language(localStorage.getItem('nova-lang')==='en')}catch{language(false)}
toggle.onclick=()=>{
 const anchor=current(),top=anchor.getBoundingClientRect().top
 language(root.lang!=='en')
 scrollBy({top:anchor.getBoundingClientRect().top-top,behavior:'instant'})
 try{localStorage.setItem('nova-lang',root.lang)}catch{}
 highlight()
}
new ResizeObserver(()=>root.style.setProperty('--top',header.offsetHeight+'px')).observe(header)
addEventListener('scroll',highlight,{passive:true})
addEventListener('load',highlight)
highlight()
document.querySelectorAll('canvas').forEach((el,index)=>{
 const k=el.id==="art"?0:index+1
 const c=el.getContext('2d'),{sin,cos,PI}=Math
 c.translate(el.width/2,el.height/2)
 c.fillStyle='#a3ccd3'
 c.globalCompositeOperation='lighter'
 for(let j=0;j<160;j++)for(let i=0;i<480;i++){
 let u=i*PI/240,v=j*PI/80,r=330+98*cos(v+3*u)+41*sin(4*u+v)+25*sin(7*u-v),x=r*cos(u),y=.78*r*sin(u)+104*sin(v+3*u)+52*cos(3*u)
 if(k){x=i*1.8-430;y=70*sin(k*u+v*.55)+40*cos(u*2+v)+j*.46-37}
 c.globalAlpha=(k?.08:.19)+.31*(1+cos(v+u*2))*.5
 c.fillStyle=j%13?'#7cbac9':'#ffffff'
 c.fillRect(x,y,1.95,1.95)
 }
})

// A static field and a small number of independently animated stars.
const sky=document.querySelector('.stars')
const field=document.createElement('canvas')
sky.append(field)
let width=0,height=0
function drawSky(){
 const w=sky.clientWidth,h=sky.clientHeight
 if(width===w && height>=h && height-h<230)return
 width=w;height=h+130
 const scale=Math.min(2,devicePixelRatio||1)
 field.width=w*scale
 field.height=height*scale
 field.style.height=height+'px'
 const ctx=field.getContext('2d')
 ctx.scale(scale,scale)
 ctx.fillStyle='#b6e4f0'
 sky.replaceChildren(field)
 let seed=47
 function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 for(let y=8;y<height;y+=18)for(let x=8;x<w;x+=18){
  const left=x+rand()*10-5,top=y+rand()*10-5
  if(rand()<.028){
   const star=document.createElement('i')
   star.style.cssText='left:'+left+'px;top:'+top+'px;--period:'+(8+rand()*10)+'s;--offset:'+(-rand()*18)+'s'
   sky.append(star)
  }else{
   ctx.globalAlpha=.09+rand()**4*.53
   ctx.beginPath()
   ctx.arc(left,top,.45+rand()*.53,0,Math.PI*2)
   ctx.fill()
  }
 }
}
drawSky()
new ResizeObserver(drawSky).observe(sky)

// Reveal content progressively in both scroll directions.
if('IntersectionObserver' in window){
 const observer=new IntersectionObserver(entries=>{
  for(const item of entries){
   item.target.classList.toggle('waiting',!item.isIntersecting)
  }
 },{rootMargin:'0px 0px -4% 0px'})
 for(const panel of panels){
  const blocks=panel.querySelectorAll(':scope > :not(canvas,.grid),.grid > details')
  blocks.forEach((block,i)=>{
   block.style.setProperty('--delay',Math.min(i,3)*.095+'s')
   block.classList.add('enter','waiting')
   observer.observe(block)
  })
 }
}
