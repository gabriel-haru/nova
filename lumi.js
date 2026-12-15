// Visualizador 3D com rotação, zoom e controles por toque, mouse e teclado.
// Renderer for the two bundled L.U.M.I. GLBs. Their meshes use rigid transforms,
// indexed triangles, linear vertex colors and untextured metallic materials.
(() => {
'use strict'
const vertex = `
attribute vec3 position, normal, tint;
uniform vec4 rotation, orbit;
uniform vec3 offset;
uniform float zoom;
varying vec3 N, P, color;
vec3 rotate(vec3 v) {
  return v + 2.0 * cross(rotation.xyz, cross(rotation.xyz,v) + rotation.w*v);
}
vec3 camera(vec3 v) {
  float z = orbit.y*v.x + orbit.x*v.z;
  return vec3(orbit.x*v.x - orbit.y*v.z, orbit.z*v.y-orbit.w*z, orbit.w*v.y+orbit.z*z);
}
void main(){
  N = camera(rotate(normal));
  P = camera(rotate(position) + offset - vec3(0.0,0.46,0.0));
  color = tint;
  gl_Position = vec4(P.xy * (1.32 * zoom), -0.8*P.z, 1.0-P.z/3.6);
}`
const fragment = `
precision highp float;
varying vec3 N, P, color;
uniform vec3 base, glow;
uniform float metal, rough;
void main(){
  vec3 n = normalize(N);
  vec3 v = normalize(vec3(0.0,0.0,3.6)-P);
  vec3 r = reflect(-v,n);
  float edge = pow(1.0-clamp(dot(v,n),0.0,1.0),4.0);
  float key = max(0.0,dot(n,normalize(vec3(-0.62,0.91,0.58))));
  float fill = max(0.0,dot(n,normalize(vec3(0.8,0.25,0.45))));
  float rim = max(0.0,dot(n,normalize(vec3(0.35,0.55,-0.9))));
  vec3 albedo = base * color;
  vec3 lit = vec3(0.19+0.09*n.y) + key*vec3(0.81,0.84,0.87)
           + fill*vec3(0.28,0.30,0.34) + rim*vec3(0.28,0.42,0.51);
  float soft = pow(max(dot(r,normalize(vec3(-0.65,0.62,0.48))),0.0), 26.0-20.0*rough);
  float strip = pow(max(dot(r,normalize(vec3(0.90,0.36,-0.25))),0.0), 40.0-30.0*rough);
  vec3 studio = vec3(0.08+0.14*max(r.y,0.0)) + vec3(2.1)*soft + vec3(1.1,1.6,1.9)*strip;
  vec3 spec = mix(vec3(0.045),base,metal);
  vec3 rgb = albedo*lit*(1.0-metal*0.68) + studio*spec*(1.0-0.65*rough)
           + edge*vec3(0.12,0.18,0.22)*(1.0-rough) + glow;
  rgb = min(rgb,vec3(0.75)) + 0.25*(1.0-exp(-max(rgb-0.75,vec3(0.0))*4.0));
  gl_FragColor = vec4(pow(max(rgb,vec3(0.0)),vec3(0.45455)), 1.0);
}`

function renderer(gl, bytes) {
  const data = new DataView(bytes)
  if (data.getUint32(0,true) !== 0x46546c67 || data.getUint32(4,true) !== 2) throw Error('Invalid GLB')
  const size = data.getUint32(12,true)
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)))
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const u = {}
  for (const key of ['orbit','offset','rotation','zoom','base','metal','rough','glow']) {
    u[key] = gl.getUniformLocation(program,key)
  }
  const [pos,norm,tint] = ['position','normal','tint'].map(key=>gl.getAttribLocation(program,key))
  // Separate index and vertex buffers are required by WebGL.
  const buffers = gltf.bufferViews.map(view => {
    const buffer = gl.createBuffer()
    gl.bindBuffer(view.target,buffer)
    gl.bufferData(view.target,new Uint8Array(bytes,28+size+(view.byteOffset||0),view.byteLength),gl.STATIC_DRAW)
    return buffer
  })
  function attribute(loc,id) {
    const acc = gltf.accessors[id]
    gl.bindBuffer(gl.ARRAY_BUFFER,buffers[acc.bufferView])
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc,acc.type==='VEC4'?4:3,acc.componentType,!!acc.normalized,0,acc.byteOffset||0)
  }
  const parts = []
  for (const node of gltf.nodes) {
    if (node.mesh == null) continue
    for (const item of gltf.meshes[node.mesh].primitives) {
      const mat = gltf.materials[item.material]
      const strength = mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1
      parts.push({
        offset:node.translation || [0,0,0], rotation:node.rotation || [0,0,0,1],
        attrs:item.attributes, index:gltf.accessors[item.indices], material:mat.pbrMetallicRoughness,
        glow:(mat.emissiveFactor || [0,0,0]).map(c=>c*strength)
      })
    }
  }
  gl.enable(gl.DEPTH_TEST)
  return (yaw,pitch,zoom) => {
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform4f(u.orbit,Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch))
    gl.uniform1f(u.zoom,zoom)
    for (const part of parts) {
      const {attrs,index,material,glow,offset,rotation} = part
      attribute(pos,attrs.POSITION)
      attribute(norm,attrs.NORMAL)
      if (attrs.COLOR_0 != null) attribute(tint,attrs.COLOR_0)
      else {
        gl.disableVertexAttribArray(tint)
        gl.vertexAttrib3f(tint,1,1,1)
      }
      gl.uniform4fv(u.rotation,rotation)
      gl.uniform3fv(u.offset,offset)
      gl.uniform3fv(u.glow,glow)
      const [r,g,b] = material.baseColorFactor
      gl.uniform3f(u.base,r,g,b)
      gl.uniform1f(u.rough,material.roughnessFactor)
      gl.uniform1f(u.metal,material.metallicFactor)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers[index.bufferView])
      gl.drawElements(gl.TRIANGLES,index.count,index.componentType,index.byteOffset||0)
    }
  }
}
// Viewer controls. Only load a GLB when its own section comes into view.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = (n,min,max) => Math.max(min,Math.min(max,n))

function mount(figure) {
  const find = name => figure.querySelector(name)
  const canvas = find('canvas')
  const image = find('img')
  const windowBox = find('.window')
  const panel = figure.closest('.screen')
  const buttons = [...figure.querySelectorAll('button')]
  const contacts = new Map()
  const yaw0 = Number(figure.dataset.yaw), pitch0 = Number(figure.dataset.pitch)
  let yaw = yaw0, pitch = pitch0, zoom = 1, spin = !reduced.matches
  let software = false, worker = null
  let started = false, visible = false, revealed = false, draw = null, frame = 0, last = 0

  function labels() {
    const en = document.documentElement.lang === 'en'
    figure.classList.toggle('paused',!spin)
    for (const b of buttons) {
      const action = b.dataset.action
      const label = action === 'spin' && !spin
        ? (en ? 'Resume rotation' : 'Retomar rotação')
        : (en ? b.dataset.en : b.dataset.pt)
      b.setAttribute('aria-label',label)
      b.title = label
      b.disabled = (action === 'out' && zoom <= .75) || (action === 'in' && zoom >= 2.8)
    }
  }
  function paint() {
    if (!draw || !visible || document.hidden || panel.hidden) return
    const side = software ? Math.min(800,Math.round(canvas.clientWidth*1.4)) :
      Math.min(1200,Math.round(canvas.clientWidth * Math.min(devicePixelRatio||1,2)))
    if (!side) return
    if (canvas.width !== side) canvas.width = canvas.height = side
    draw(yaw,pitch,zoom)
  }
  function tick(time) {
    if (time - last >= 32) {
      yaw = (yaw + Math.min(time-last,66)*.000155) % (2*Math.PI)
      last = time
      paint()
    }
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    if (!visible || !draw || panel.hidden || document.hidden) return
    paint()
    if (revealed && spin && !contacts.size && !figure.classList.contains('closing')) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  function fail() {
    worker?.terminate()
    worker = null
    draw = null
    sync()
    image.hidden = false
    canvas.hidden = true
    find('.controls').hidden = true
    find('.load-state').hidden = true
    find('.unavailable').hidden = false
  }
  function softwareRenderer(bytes) {
    software = true
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('Canvas unavailable')
    worker = new Worker('lumi-cpu.js?v=15')
    let busy = false, latest = null
    const send = view => {
      busy = true
      latest = null
      worker.postMessage(view)
    }
    worker.onerror = fail
    worker.onmessage = ({data}) => {
      const {pixels,size} = data
      if (size === canvas.width) {
        ctx.putImageData(new ImageData(pixels,size,size),0,0)
        image.hidden = true
      }
      busy = false
      if (latest && visible && !panel.hidden && !document.hidden) send(latest)
    }
    worker.postMessage({bytes},[bytes])
    return (yaw,pitch,zoom)=>{
      const view = {yaw,pitch,zoom,size:canvas.width}
      if (busy) latest = view
      else send(view)
    }
  }
  async function load() {
    started = true
    try {
      const gl = canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'})
      const response = await fetch(figure.dataset.file)
      if (!response.ok) throw Error('GLB '+response.status)
      const bytes = await response.arrayBuffer()
      draw = gl ? renderer(gl,bytes) : softwareRenderer(bytes)
      canvas.hidden = false
      image.hidden = !software
      find('.load-state').hidden = true
      find('.unavailable').hidden = true
      find('.controls').hidden = false
      labels()
      sync()
    } catch (err) {
      console.warn('L.U.M.I.',err)
      fail()
    }
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail()})
  canvas.addEventListener('webglcontextrestored',load)
  function reveal() {
    if (figure.classList.contains('open')) return
    revealed = reduced.matches
    figure.classList.add('open')
    if (!started) load()
    const animations = windowBox.getAnimations?.() || []
    Promise.all(animations.map(a=>a.finished)).then(()=>{
      if (panel.hidden || figure.classList.contains('closing')) return
      revealed = true
      sync()
    }).catch(()=>{}) // Interrupted by navigation.
  }
  const observer = new IntersectionObserver(entries=>{
    visible = entries[entries.length-1].isIntersecting && !panel.hidden
    if (visible) reveal()
    sync()
  })
  observer.observe(find('.aperture'))
  new MutationObserver(()=>{
    if (panel.hidden) {
      visible = revealed = false
      contacts.clear()
      figure.classList.remove('open','closing')
      sync()
    }
  }).observe(panel,{attributes:true,attributeFilter:['hidden']})
  new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
  new ResizeObserver(paint).observe(canvas)
  document.addEventListener('visibilitychange',sync)
  reduced.addEventListener('change',()=>{
    spin = !reduced.matches
    if (reduced.matches) revealed = true
    labels()
    sync()
  })
  function control(action) {
    if (action === 'spin') spin = !spin
    else {
      spin = false
      if (action === 'reset') {yaw=yaw0;pitch=pitch0;zoom=1}
      if (action === 'in' || action === 'out') zoom=clamp(zoom*(action==='in'?1.22:1/1.22),.75,2.8)
      if (action === 'left') yaw += .16
      if (action === 'right') yaw -= .16
      if (action === 'up') pitch = clamp(pitch+.12,-1.5,1.5)
      if (action === 'down') pitch = clamp(pitch-.12,-1.5,1.5)
    }
    labels()
    sync()
  }
  for (const b of buttons) b.addEventListener('click',()=>control(b.dataset.action))
  canvas.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const action = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',
      '+':'in','=':'in','-':'out',' ':'spin',Home:'reset'}[e.key]
    if (!action) return
    e.preventDefault()
    control(action)
  })
  const distance = ()=>{
    const [a,b] = contacts.values()
    return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
  }
  // Let the browser handle vertical pans. A tap or a scroll must not stop the spin.
  let gesture = ''
  function manipulate() {
    gesture = 'drag'
    spin = false
    labels()
    sync()
  }
  canvas.addEventListener('pointerdown',e=>{
    if (e.button !== 0 || contacts.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    contacts.set(e.pointerId,e)
    if (e.pointerType === 'touch' && contacts.size === 1) gesture = 'pending'
    else manipulate()
  })
  canvas.addEventListener('pointermove',e=>{
    const prev = contacts.get(e.pointerId)
    if (!prev || gesture === 'scroll') return
    const starting = gesture === 'pending'
    if (starting) {
      const dx = Math.abs(e.clientX-prev.clientX)
      const dy = Math.abs(e.clientY-prev.clientY)
      if (Math.max(dx,dy) < 9) return
      if (dx <= dy*1.25) {gesture = 'scroll';return}
      manipulate()
    }
    if (contacts.size === 2) {
      const before = distance()
      contacts.set(e.pointerId,e)
      zoom = clamp(zoom * distance()/before,.75,2.8)
      labels()
    } else {
      const rate = Math.PI*1.35/canvas.clientWidth
      yaw -= (e.clientX-prev.clientX)*rate
      if (!starting) pitch = clamp(pitch+(e.clientY-prev.clientY)*rate,-1.5,1.5)
      contacts.set(e.pointerId,e)
    }
    paint()
  })
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(event,e=>{if (contacts.delete(e.pointerId)) sync()})
  }
}
document.querySelectorAll('.lumi').forEach(mount)
})()
