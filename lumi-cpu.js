// Renderização dos modelos 3D em navegadores sem WebGL.
// Software path for browsers without WebGL. This worker rasterizes the same
// triangles as the GPU path. Only the latest camera position needs a frame.
'use strict'
let meshes, depth, pixels
function readMeshes(bytes) {
  const length = new DataView(bytes).getUint32(12,true)
  const model = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)))
  const arrays = model.accessors.map(acc => {
    const view = model.bufferViews[acc.bufferView]
    const Type = {5126:Float32Array,5123:Uint16Array,5121:Uint8Array}[acc.componentType]
    return new Type(bytes,28+length+view.byteOffset,view.byteLength/Type.BYTES_PER_ELEMENT)
  })
  // The pair of models uses translations and half-turns around Y on mirrored parts.
  return model.nodes.filter(n=>n.mesh!=null).map(node=>{
    const parts = model.meshes[node.mesh].primitives
    const attrs = parts[0].attributes
    const p = arrays[attrs.POSITION], n = arrays[attrs.NORMAL]
    const color = arrays[attrs.COLOR_0]
    const [x,y,z] = node.translation
    const sign = node.rotation ? -1 : 1
    const points = new Float32Array(p.length/3*7)
    for (let i=0,j=0;i<p.length;i+=3,j+=7) {
      points[j] = p[i]*sign+x
      points[j+1] = p[i+1]+y-.46
      points[j+2] = p[i+2]*sign+z
      points[j+3] = n[i]*sign
      points[j+4] = n[i+1]
      points[j+5] = n[i+2]*sign
      points[j+6] = color ? color[i/3*4]/255 : 1
    }
    const groups = parts.map(part=>{
      const m = model.materials[part.material]
      const {baseColorFactor,metallicFactor,roughnessFactor} = m.pbrMetallicRoughness
      const glow = (m.emissiveFactor||[0,0,0]).map(v=>v*(m.extensions?.KHR_materials_emissive_strength?.emissiveStrength||1))
      const albedo = baseColorFactor.map(v=>v*(1-.68*metallicFactor))
      const gloss = (1-roughnessFactor*.65)*(.045+metallicFactor*.17)
      return {indices:arrays[part.indices],albedo,gloss,glow}
    })
    return {points,groups,screen:new Float32Array(p.length/3*5)}
  })
}

function project(mesh,w,c,s,t,u,k) {
  const a=mesh.points, b=mesh.screen
  for (let i=0,j=0;i<a.length;i+=7,j+=5) {
    const z=s*a[i]+c*a[i+2], y=a[i+1]
    const d=u*y+t*z, scale=1/(1-d/3.6)
    b[j]=w+(c*a[i]-s*a[i+2])*k*scale
    b[j+1]=w-(t*y-u*z)*k*scale
    b[j+2]=d*scale
    const nz=s*a[i+3]+c*a[i+5], ny=a[i+4]
    const X=c*a[i+3]-s*a[i+5], Y=t*ny-u*nz, Z=u*ny+t*nz
    const key=Math.max(0,-.5*X+.73*Y+.47*Z)
    const fill=Math.max(0,.85*X+.27*Y+.48*Z)
    const rim=Math.max(0,.31*X+.49*Y-.81*Z)
    b[j+3]=a[i+6]*(.19+.09*Y+.84*key+.30*fill+.41*rim)
    const rx=2*X*Z, ry=2*Y*Z, rz=2*Z*Z-1
    const soft=Math.max(0,-.64*rx+.61*ry+.47*rz)
    const edge=1-Math.max(0,Z)
    b[j+4]=.08+.14*Math.max(0,ry)+2*soft**16+1.4*edge**4
  }
}
const srgb=Uint8Array.from({length:4096},(_,i)=>{
  const v=i/2048
  return Math.round(255*(Math.min(v,.75)+.25*(1-Math.exp(-4*Math.max(v-.75,0))))**(1/2.2))
})

function raster(b,group,size) {
  const {indices,albedo,gloss,glow}=group
  const [r,g,blue]=albedo, [er,eg,eb]=glow
  for (let i=0;i<indices.length;i+=3) {
    const a=5*indices[i], h=5*indices[i+2], j=5*indices[i+1]
    const x=b[a], y=b[a+1], x1=b[h], y1=b[h+1], x2=b[j], y2=b[j+1]
    const dx=x1-x, dy=y1-y, ex=x2-x, ey=y2-y
    const area=dx*ey-dy*ex
    if (area<=0) continue
    const left=Math.max(0,Math.ceil(Math.min(x,x1,x2)))
    const right=Math.min(size-1,Math.floor(Math.max(x,x1,x2)))
    if (left>right) continue
    const top=Math.max(0,Math.ceil(Math.min(y,y1,y2)))
    const end=Math.min(size-1,Math.floor(Math.max(y,y1,y2)))
    const inv=1/area
    for (let py=top;py<=end;py++) {
      let v=(left-x)*ey-(py-y)*ex, w=(py-y)*dx-(left-x)*dy
      let id=py*size+left
      for (let px=left;px<=right;px++,id++,v+=ey,w-=dy) {
        const u=area-v-w
        if (v<0 || w<0 || u<0) continue
        const d=(u*b[a+2]+v*b[h+2]+w*b[j+2])*inv
        if (d<=depth[id]) continue
        depth[id]=d
        const l=(u*b[a+3]+v*b[h+3]+w*b[j+3])*inv
        const f=(u*b[a+4]+v*b[h+4]+w*b[j+4])*inv*gloss
        const m=id*4
        pixels[m]=srgb[Math.min(4095,2048*(r*l*.965+f+er))|0]
        pixels[m+1]=srgb[Math.min(4095,2048*(g*l+f*1.06+eg))|0]
        pixels[m+2]=srgb[Math.min(4095,2048*(blue*l*1.04+f*1.12+eb))|0]
        pixels[m+3]=255
      }
    }
  }
}
self.onmessage = ({data})=>{
  if (data.bytes) {
    meshes=readMeshes(data.bytes)
    return
  }
  const {size,yaw,pitch,zoom}=data
  if (!depth || depth.length!==size*size) depth=new Float32Array(size*size)
  depth.fill(-Infinity)
  pixels = new Uint8ClampedArray(size*size*4)
  const c=Math.cos(yaw),s=Math.sin(yaw),t=Math.cos(pitch),u=Math.sin(pitch)
  for (const mesh of meshes) {
    project(mesh,(size-1)/2,c,s,t,u,size*.66*zoom)
    for (const group of mesh.groups) raster(mesh.screen,group,size)
  }
  self.postMessage({pixels,size},[pixels.buffer])
}
