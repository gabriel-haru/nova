const root=document.documentElement
const toggle=document.querySelector('#lang')
const links=[...document.querySelectorAll('nav a')]
const panels=links.map(link=>document.querySelector(link.hash))
const header=document.querySelector('header')
function current(){
 const edge=header.offsetHeight+innerHeight*.25
 return panels.filter(p=>p.getBoundingClientRect().top<=edge).pop()||panels[0]
}
function highlight(){
 const active=current()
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
 if(k) for(let x=-560;x<560;x+=22)for(let y=-500;y<500;y+=22)c.fillRect(x,y,1.4,1.4)
 c.globalCompositeOperation='lighter'
 for(let j=0;j<160;j++)for(let i=0;i<480;i++){
 let u=i*PI/240,v=j*PI/80,r=330+98*cos(v+3*u)+41*sin(4*u+v)+25*sin(7*u-v),x=r*cos(u),y=.78*r*sin(u)+104*sin(v+3*u)+52*cos(3*u)
 if(k){x=i*1.8-430;y=70*sin(k*u+v*.55)+40*cos(u*2+v)+j*.46-37}
 c.globalAlpha=(k?.08:.19)+.31*(1+cos(v+u*2))*.5
 c.fillStyle=j%13?'#7cbac9':'#ffffff'
 c.fillRect(x,y,1.95,1.95)
 }
})
