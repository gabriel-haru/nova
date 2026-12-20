// Rolagem contínua entre as seções por mouse, toque ou teclado.
const root = document.documentElement
const screens = [...document.querySelectorAll('.screen')]
const links = [...document.querySelectorAll('nav a')]
const cue = document.querySelector('.cue')
const readOn = document.querySelector('#read-on')
const compact = matchMedia('(max-width: 900px)')
const toggle = document.querySelector('#lang')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const findPage = hash => links.findIndex(link => link.hash === (hash === '#arquivos' ? '#proposito' : hash))
if (location.hash === '#arquivos') history.replaceState(null, '', '#proposito')
let active = Math.max(0, findPage(location.hash))
let changing = false
let pending = null
let touch = null

function language(en) {
  root.lang = en ? 'en' : 'pt-BR'
  toggle.setAttribute('aria-checked', String(en))
  toggle.setAttribute('aria-label', en ? 'Language: English' : 'Idioma: inglês')
}
try { language(localStorage.getItem('nova-lang') === 'en') } catch { language(false) }
toggle.onclick = () => {
  language(root.lang !== 'en')
  try { localStorage.setItem('nova-lang', root.lang) } catch {}
}

// On phones the first tap leads to the text, not past the rest of the section.
const readingBlocks = screens.map(panel=>panel.querySelector('.purpose-body, .support-body'))
function refreshCue() {
  const panel = screens[active]
  const more = compact.matches && !!readingBlocks[active] && !atEdge(panel,1)
  if (readOn.hidden === more) readOn.hidden = !more
  const hideCue = more || active === screens.length-1
  if (cue.hidden !== hideCue) cue.hidden = hideCue
}
readOn.addEventListener('click',()=>{
  const body = readingBlocks[active]
  if (!body || changing) return
  const panel = screens[active]
  const toText = body.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12
  const stride = panel.clientHeight*.84
  panel.scrollBy({
    top:toText > 44 ? Math.min(toText,stride) : stride,
    behavior:motion.matches ? 'instant' : 'smooth'
  })
})
const observeReading = new ResizeObserver(refreshCue)
screens.forEach((panel,i)=>{
  if (!readingBlocks[i]) return
  panel.addEventListener('scroll',()=>{ if (i===active) refreshCue() },{passive:true})
  observeReading.observe(panel)
  observeReading.observe(readingBlocks[i])
})
compact.addEventListener('change',refreshCue)

// Load YouTube only when the viewer is in sight. A new visit starts from the beginning.
const videoScreen = document.querySelector('#proposito .video-screen')
const videoPanel = videoScreen.closest('.screen')
let videoInView = false
let videoFrame = null
function syncVideo() {
  if (videoPanel.hidden) {
    videoFrame?.remove()
    videoFrame = null
    videoInView = false
    return
  }
  const en = root.lang === 'en'
  if (!videoFrame && videoInView && !document.hidden) {
    const template = videoScreen.querySelector('template')
    videoFrame = template.content.firstElementChild.cloneNode(true)
    videoFrame.src += en ? '&hl=en' : '&hl=pt-BR'
    videoScreen.append(videoFrame)
  }
  if (videoFrame) videoFrame.title = en ? 'N.O.V.A. project video on YouTube' : 'Vídeo do projeto N.O.V.A. no YouTube'
}
const videoObserver = new IntersectionObserver(entries=>{
  const entry = entries[entries.length-1]
  videoInView = entry.isIntersecting && entry.intersectionRatio >= .51
  syncVideo()
}, {threshold:.51})
videoObserver.observe(videoScreen)
document.addEventListener('visibilitychange',syncVideo)

function displayPage() {
  screens.forEach((screen, i) => {
    screen.hidden = i !== active
    if (i === active) links[i].setAttribute('aria-current', 'page')
    else links[i].removeAttribute('aria-current')
  })
  if (active < screens.length - 1) cue.href = links[active + 1].hash
  refreshCue()
  syncVideo()
}
root.classList.add('ready')
displayPage()
toggle.addEventListener('click', displayPage)
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

// Finish the exit before exposing the next panel. A long panel scrolls natively.
async function show(index, mode = 'replace', fromEnd = false) {
  if (index < 0 || index >= screens.length) return
  if (changing) {
    if (mode !== 'replace') pending = [index, mode, fromEnd]
    return
  }
  const old = screens[active]
  if (index === active) {
    old.scrollTo({top:0,behavior:motion.matches ? 'instant' : 'smooth'})
    return
  }
  changing = true
  touch = null
  const dir = Math.sign(index - active)
  const animate = !motion.matches && typeof old.animate === 'function'
  const focusPanel = old.contains(document.activeElement) || document.activeElement === cue
  const next = screens[index]
  if (animate) {
    const frame=old.querySelector('.lumi.open')
    if (frame && frame.getBoundingClientRect().bottom>0 && frame.getBoundingClientRect().top<innerHeight) {
      frame.classList.add('closing')
      await Promise.all(frame.querySelector('.window').getAnimations().map(a=>a.finished.catch(()=>{})))
      frame.classList.remove('open','closing')
    }
    await old.animate([
      {opacity:1,transform:'translateY(0)'},
      {opacity:0,transform:'translateY(' + (-dir * 18) + 'px)'}
    ], {duration:220,easing:'ease-in',fill:'forwards'}).finished.catch(()=>{})
    old.getAnimations().forEach(a => a.cancel())
  }
  active = index
  displayPage()
  if (mode !== 'history') {
    history[mode + 'State'](null, '', links[active].hash)
  }
  next.scrollTop = fromEnd ? next.scrollHeight : 0
  refreshCue()
  if (focusPanel) next.focus({preventScroll:true})
  if (animate) {
    const blocks = [...next.querySelectorAll(':scope > :is(main,section) > *, :scope > footer')]
    const visible = blocks.filter(el=>{
      if (el.classList.contains('lumi')) return false
      const rect=el.getBoundingClientRect()
      return rect.bottom > 0 && rect.top < innerHeight
    })
    await Promise.all(visible.map((el,i) => el.animate([
      {opacity:0,translate:'0 '+(dir*24)+'px'},
      {opacity:1,translate:'0 0'}
    ], {duration:470,delay:Math.min(i,3)*64,easing:'cubic-bezier(.2,.72,.2,1)',fill:'backwards'}).finished.catch(()=>{})))
  }
  changing = false
  if (pending) {
    const request=pending
    pending=null
    show(...request)
  }
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return
  const a = event.target.closest('a[href^="#"]')
  if (!a) return
  const index = findPage(a.hash)
  if (index < 0) return
  event.preventDefault()
  show(index, 'push')
})
addEventListener('hashchange', () => show(Math.max(0,findPage(location.hash)), 'history'))
function atEdge(panel, direction) {
  return direction > 0 ? panel.scrollHeight - panel.clientHeight - panel.scrollTop <= 2 : panel.scrollTop <= 2
}
function step(direction) {
  if (!changing) show(active + direction, 'replace', direction < 0)
}

// Treat trackpad momentum as part of the original gesture.
let lastWheel = -Infinity, delta = 0, lastDirection = 0, consumed = false
addEventListener('wheel', e => {
  if (document.querySelector("dialog[open]")) return
  if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
  const dir = Math.sign(e.deltaY)
  const now = performance.now()
  if (now - lastWheel > 160 || dir !== lastDirection) {
    delta = 0
    consumed = false
  }
  lastWheel = now
  lastDirection = dir
  if (changing || consumed) {
    consumed = true
    e.preventDefault()
    return
  }
  const panel = screens[active]
  const dy = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? panel.clientHeight : 1)
  if (!atEdge(panel, dir)) {
    const remaining = dir > 0 ? panel.scrollHeight - panel.clientHeight - panel.scrollTop : panel.scrollTop
    if (remaining <= Math.abs(dy) + 2) consumed = true
    if (!panel.contains(e.target)) {
      e.preventDefault()
      panel.scrollTop += dy
    }
    return
  }
  e.preventDefault()
  delta += Math.abs(dy)
  if (delta >= 28) {
    consumed = true
    step(dir)
  }
}, {passive:false})

addEventListener('touchstart', e => {
  if (document.querySelector("dialog[open]")) {touch=null;return}
  touch = null
  if (changing || e.touches.length !== 1) return
  const point = e.touches[0], panel = screens[active]
  touch = {x:point.clientX,y:point.clientY,start:atEdge(panel,-1),end:atEdge(panel,1)}
}, {passive:true})
// Once a horizontal drag or a pinch starts it cannot also turn the page.
addEventListener('touchmove',e=>{
  if (!touch) return
  if (e.touches.length !== 1) {touch=null;return}
  const dx = Math.abs(e.touches[0].clientX-touch.x)
  const dy = Math.abs(e.touches[0].clientY-touch.y)
  if (dx >= 9 && dx > dy) touch = null
}, {passive:true})
addEventListener('touchcancel', () => {touch=null}, {passive:true})
addEventListener('touchend', e => {
  if (!touch || e.touches.length || changing) return
  const point = e.changedTouches[0], dy = touch.y - point.clientY
  if (Math.abs(dy) > 48 && Math.abs(dy) > 1.3 * Math.abs(touch.x - point.clientX)
      && (dy > 0 ? touch.end : touch.start)) step(Math.sign(dy))
  touch=null
}, {passive:true})

addEventListener('keydown', e => {
  if (document.querySelector("dialog[open]")) return
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea,select,[contenteditable]')) return
  if (e.key === ' ' && e.target.closest('button')) return
  const panel=screens[active]
  const dir = {ArrowDown:1,ArrowUp:-1,PageDown:1,PageUp:-1,' ':e.shiftKey?-1:1}[e.key]
  if (!dir) return
  e.preventDefault()
  if (changing) return
  if (atEdge(panel,dir)) {
    if (!e.repeat) step(dir)
  } else {
    panel.scrollBy({top:dir*(e.key.startsWith('Arrow')?52:panel.clientHeight*.84),
      behavior:motion.matches?'instant':'smooth'})
  }
})

// Keep the photo's save menu and drag gestures off without blocking scrolling.
const portrait = document.querySelector('#sobre .portrait')
for (const type of ['contextmenu', 'dragstart']) {
  portrait?.addEventListener(type, event => event.preventDefault())
}

const faces = ['(˶ᵔ ᵕ ᵔ˶)','(｡•̀ᴗ-)✧','(づ｡◕‿‿◕｡)づ','( • ᴗ • )','(⌐■_■)','( ^‿^ )ノ','( •̀ᴗ•́ )و']
let faceIndex = 0
setInterval(() => {
  faceIndex = (faceIndex+1) % faces.length
  document.querySelector('#face').textContent = faces[faceIndex]
}, 5000)

// A uniform 18px lattice. Each dot breathes once per beat. Diagonals
// shrink to a point, then grow in the opposite direction on each beat.
const dots = document.querySelector('.dots')
const beatMs = 2000
const spacing = 18
const tileWidth = 32 * spacing
const tileHeight = 24 * spacing
const field = document.createElement('canvas')
const tile = document.createElement('canvas')
const ctx = field.getContext('2d')
const ink = tile.getContext('2d')
dots.append(field)

const points = []
for (let y=9; y<tileHeight; y+=spacing) {
  for (let x=9; x<tileWidth; x+=spacing) {
    const v=Math.sin(x*12.9898+y*78.233)*43758.5453
    const n=v-Math.floor(v)
    points.push({x, y, phase: (n*173 % 2)*Math.PI, diagonal:n<.028, bright:n<.055})
  }
}

// Paint one small tile and repeat it, keeping animation cost low on large screens.
function paintGrid(ms) {
  ink.clearRect(0,0,tileWidth,tileHeight)
  const time = Math.PI * (ms % (2*beatMs)) / beatMs
  for (const {x,y,phase,diagonal,bright} of points) {
    const wave = Math.cos(time+phase)
    const size = wave*wave
    ink.globalAlpha = bright ? .31+.46*size : .24+.12*size
    ink.beginPath()
    if (diagonal) {
      const reach = 2.25*size
      const slope = Math.sign(wave)*reach
      ink.moveTo(x-reach,y+slope)
      ink.lineTo(x+reach,y-slope)
      ink.stroke()
    } else {
      ink.arc(x,y,.46+.54*size,0,Math.PI*2)
      ink.fill()
    }
  }
  ctx.clearRect(0,0,field.width,field.height)
  for (let y=0;y<field.height;y+=tile.height) {
    for (let x=0;x<field.width;x+=tile.width) ctx.drawImage(tile,x,y)
  }
}

function resizeGrid() {
  const scale=Math.min(2,devicePixelRatio || 1)
  const width=dots.clientWidth, height=dots.clientHeight
  field.width=Math.ceil(width*scale)
  field.height=Math.ceil(height*scale)
  field.style.width=width+'px'
  field.style.height=height+'px'
  tile.width=Math.round(tileWidth*scale)
  tile.height=Math.round(tileHeight*scale)
  ink.scale(tile.width/tileWidth,tile.height/tileHeight)
  ink.fillStyle=ink.strokeStyle='#a3d3de'
  ink.lineWidth=1.45
  ink.lineCap='round'
  paintGrid(motion.matches ? 0 : performance.now())
}
let frameId, lastPaint=-Infinity
function animateGrid(ms) {
  if (ms-lastPaint>=1000/30-1) {
    paintGrid(ms)
    lastPaint=ms
  }
  frameId=requestAnimationFrame(animateGrid)
}
function startGrid() {
  cancelAnimationFrame(frameId)
  resizeGrid()
  if (!motion.matches && !document.hidden) frameId=requestAnimationFrame(animateGrid)
}
new ResizeObserver(resizeGrid).observe(dots)
motion.addEventListener('change',startGrid)
document.addEventListener('visibilitychange',startGrid)
startGrid()

// Draw the static ring once.
{
 const el=document.querySelector('#art')
 const c=el.getContext('2d'),{sin,cos,PI}=Math
 c.translate(el.width/2,el.height/2)
 c.fillStyle='#a3ccd3'
 c.globalCompositeOperation='lighter'
 for(let j=0;j<160;j++)for(let i=0;i<480;i++){
 let u=i*PI/240,v=j*PI/80,r=330+98*cos(v+3*u)+41*sin(4*u+v)+25*sin(7*u-v),x=r*cos(u),y=.78*r*sin(u)+104*sin(v+3*u)+52*cos(3*u)
 c.globalAlpha=.19+.31*(1+cos(v+u*2))*.5
 c.fillStyle=j%13?'#7cbac9':'#ffffff'
 c.fillRect(x,y,1.95,1.95)
 }
}


// APOIA.se uses one public campaign page for both monthly rewards.
const monthly = 'https://apoia.se/projectnova'
const campaigns = {
  observador: 'https://apoia.se/projectnovaobservador',
  colaborador: monthly,
  pioneiro: monthly
}
const observerEnd = Date.parse('2027-12-11T00:00:00-03:00')
const terms = document.querySelector('#terms')
const readTerms = document.querySelector('#read-terms')
const go = document.querySelector('#go')
const observerButton = document.querySelector('#open-observador')
let selectedPlan = ''

function campaignURL(plan) {
  if (plan === 'observador' && Date.now() >= observerEnd) return ''
  return Object.hasOwn(campaigns, plan) ? campaigns[plan] : ''
}

function resetTerms() {
  selectedPlan = ''
  readTerms.checked = false
  go.disabled = true
}
function refreshSupport() {
  const ended = !campaignURL('observador')
  observerButton.hidden = ended
  document.querySelector('#ended').hidden = !ended
  if (ended && selectedPlan === 'observador' && terms.open) terms.close()
}
function checkTerms() {
  refreshSupport()
  go.disabled = !(terms.open && readTerms.checked && campaignURL(selectedPlan))
}

for (const btn of document.querySelectorAll('.open-terms')) {
  const card = btn.closest('article')
  btn.addEventListener('click', () => {
    refreshSupport()
    if (!campaignURL(card.dataset.plan)) return
    resetTerms()
    selectedPlan = card.dataset.plan
    const name = card.querySelector('h3 [lang="pt-BR"]').textContent
    const amount = card.querySelector('strong').innerText
    const once = selectedPlan === 'observador'
    const en = root.lang === 'en'
    document.querySelector('#selected').textContent = ['h3','strong','small','p']
      .map(s => card.querySelector(s).innerText).join(' · ')
    const payment = once ? (en ? 'one time' : 'em pagamento único') : (en ? 'per month' : 'por mês')
    document.querySelector('#next-step').textContent = en
      ? `On APOIA.se, find “Recompensas” (Rewards) and select “${name}” (${amount} ${payment}). Check the amount and billing frequency before confirming.`
      : `Na APOIA.se, vá até “Recompensas” e escolha “${name}” (${amount} ${payment}). Confira o valor e a frequência da cobrança antes de confirmar.`
    terms.showModal()
    terms.scrollTop = 0
  })
}
readTerms.addEventListener('change', checkTerms)
terms.addEventListener('close', resetTerms)
go.addEventListener('click', () => {
  checkTerms()
  if (go.disabled) return
  const url = campaignURL(selectedPlan)
  if (!url) return
  terms.close()
  resetTerms()
  location.assign(url)
})
// A restored tab must never reuse a previous confirmation.
addEventListener('pageshow', () => {
  if (terms.open) terms.close()
  resetTerms()
  refreshSupport()
})
document.addEventListener('visibilitychange', refreshSupport)
refreshSupport()
