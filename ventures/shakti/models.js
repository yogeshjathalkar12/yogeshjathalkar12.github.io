// Shakti: 3D models that move as you scroll. The four machines are the project's own CAD parts (see build_shakti_models.py). A visitor can turn a model but never zoom into it.
// Nothing is drawn while the page is still: a picture is made only when the scroll position, size, theme or drag changes.
import * as T from '/ventures/rta/three/three.module.min.js'
const DIR='/ventures/shakti/models/', V=(x,y,z)=>new T.Vector3(x,y,z), clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t
const ease=(p,a,b)=>{const t=clamp((p-a)/(b-a));return t*t*(3-2*t)}
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches, root=document.documentElement
let R,env; const stages=[]
const mat=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.62,metalness:.12,...o})
async function cad(name){ // a CAD group: root is z-up in metres, children named by part group
  const [h,b]=await Promise.all([fetch(DIR+name+'.json').then(r=>r.json()),fetch(DIR+name+'.bin').then(r=>r.arrayBuffer())]), g=new T.Group(); g.rotation.x=-Math.PI/2; g.p={}
  for(const q of h.parts){const e=new T.BufferGeometry(),n=q.v*8
    e.setAttribute('position',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Uint16Array(b,q.o,q.v*4),4),3,0,true))
    e.setAttribute('normal',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int8Array(b,q.o+n,q.v*4),4),3,0,true))
    e.setIndex(new T.BufferAttribute(new (q.big?Uint32Array:Uint16Array)(b,q.o+n+q.v*4,q.i),1))
    const m=new T.Mesh(e,mat(q.c,{side:T.DoubleSide})), w=new T.Group(); m.frustumCulled=false; m.scale.setScalar(h.s); m.position.set(...h.lo); w.add(m); g.add(w); g.p[q.g]=w; w.m=m.material}
  return g}
const see=(w,o)=>{w.m.transparent=o<1;w.m.opacity=o;w.m.depthWrite=o>.95;w.visible=o>.01}
let blob; function shadow(w,d,o=.34){if(!blob){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),q=x.createRadialGradient(64,64,4,64,64,64);q.addColorStop(0,'#000');q.addColorStop(.45,'rgba(0,0,0,.55)');q.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=q;x.fillRect(0,0,128,128);blob=new T.CanvasTexture(c)}
  const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:blob,transparent:true,opacity:o,depthWrite:false}));m.renderOrder=-1;return m}
const line=(pts,c,o=1)=>new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:c,transparent:o<1,opacity:o}))
// every model returns {o: object, pose(p), at: look-at point, r: radius to fit, w: half width, yaw:[from,to], tilt}
const MODELS={
  async lift(){const f=await cad('sampati'),P=f.p,o=new T.Group(); P.skin.m.side=T.FrontSide; P.payload.visible=false; o.add(f)
    return {o,at:V(0,.05,0),box:[2.6,1.2],yaw:[-.62,.42],tilt:.13,pose(p){const e=ease(p,.38,1);f.position.y=mix(-.05,.22,e);o.rotation.z=mix(.1,-.03,e)}}},
  async sampati(){const f=await cad('sampati'),P=f.p,o=new T.Group(); P.skin.m.side=T.FrontSide; o.add(f)
    return {o,at:V(0,.05,0),box:[2.75,1.6],yaw:[-.95,.55],tilt:.24,pose(p){const e=ease(p,.3,.62); P.payload.visible=e>.01; P.payload.position.z=-e*.95; P.pod.position.z=-e*.62; for(const n of['motor','props'])P[n].position.x=-e*(n=='props'?.75:.42)}}},
  async vahak(){const f=await cad('vahak'),P=f.p,o=new T.Group(),s=shadow(9.6,3.8);s.position.set(4,.01,0);o.add(f,s)
    return {o,at:V(4,1.75,0),box:[4.9,2.7],yaw:[-.9,.6],tilt:.2,pose(p){const e=ease(p,.3,.62); see(P.cab,mix(1,.13,e));see(P.glass,mix(1,.1,e));see(P.cargo,mix(1,.13,e));see(P.seats,mix(1,.25,e));see(P.chassis,mix(1,.2,e));see(P.trim,mix(1,.2,e)); P.pod.position.z=P.eyes.position.z=e*.75}}},
  async ignis(){const f=await cad('ignis'),P=f.p,o=new T.Group(),s=shadow(2,1.8);s.position.set(0,.005,0);o.add(f,s)
    return {o,at:V(0,1.2,0),box:[1.5,2.7],yaw:[-1.3,-.3],tilt:.12,pose(p,k){const d=1-ease(p,.2,.62); P.mast2.position.z=-1.12*d; P.mast3.position.z=-2.2*d; for(const n of['head','coils','cap'])P[n].position.z=-2.2*d; k.at.y=2.25}}},
  async astraq(){const f=await cad('astraq'),P=f.p,o=new T.Group(),s=shadow(4.5,1.9);s.position.set(.6,.005,-.6);o.add(f,s)
    return {o,at:V(.6,.78,-.6),box:[2.05,1.25],yaw:[-.7,.35],tilt:.46,pose(p){const e=ease(p,.28,.6); P.lid.position.z=e*.55; see(P.lid,mix(.45,.12,e)); see(P.case,mix(.34,.1,e)); P.beams.m.emissive.set('#e0261c'); see(P.beams,ease(p,.45,.6)); P.beams.m.emissiveIntensity=.8}}},
  async astrr(dark){ // a globe with its real coastlines, orbits and a watch cone above India
    const o=new T.Group(),g=new T.Group(),ll=(a,b,r=1)=>V(r*Math.cos(a)*Math.cos(b),r*Math.sin(a),-r*Math.cos(a)*Math.sin(b)),d=Math.PI/180
    g.add(new T.Mesh(new T.SphereGeometry(.994,64,40),mat('#1d2125',{roughness:.8})))
    const land=await fetch(DIR+'coast.json').then(r=>r.json()),pos=[]; for(const l of land)for(let i=0;i+3<l.length;i+=2){const a=ll(l[i+1]*d,l[i]*d,1.001),b=ll(l[i+3]*d,l[i+2]*d,1.001);pos.push(a.x,a.y,a.z,b.x,b.y,b.z)}
    g.add(new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)),new T.LineBasicMaterial({color:'#c9cdd0'})))
    for(let a=-60;a<=60;a+=30)g.add(line([...Array(97)].map((_,i)=>ll(a*d,i*3.75*d,1)),'#8b9197',.22)); for(let b=0;b<180;b+=30)g.add(line([...Array(97)].map((_,i)=>ll(i*3.75*d,b*d,1)),'#8b9197',.22))
    const up=ll(20*d,78*d,1), cone=new T.Mesh(new T.ConeGeometry(.34,.62,40,1,true),new T.MeshBasicMaterial({color:'#e8832a',transparent:true,opacity:.2,side:T.DoubleSide,depthWrite:false})); cone.position.copy(up).multiplyScalar(1.31); cone.quaternion.setFromUnitVectors(V(0,-1,0),up); g.add(cone); o.add(g)
    const sats=[]; [[1.42,.5,.2,0],[1.55,1.15,1.7,2],[1.36,1.5,2.9,4],[1.66,-.75,.9,1],[1.5,-1.2,3.8,3]].forEach(([r,inc,node,ph],i)=>{const h=new T.Group();h.rotation.set(inc,node,0,'YXZ');h.add(line([...Array(129)].map((_,j)=>V(r*Math.cos(j*Math.PI/64),0,r*Math.sin(j*Math.PI/64))),'#8b9197',.75))
      const s=new T.Group(),b=i==3?'#e8832a':'#e6e8e9',body=new T.Mesh(new T.BoxGeometry(.045,.045,.06),mat(b)); s.add(body); for(const x of[-1,1]){const w=new T.Mesh(new T.BoxGeometry(.1,.004,.045),mat('#3f5f8a'));w.position.x=x*.078;s.add(w)} h.add(s);o.add(h);sats.push([s,r,ph,i%2?1:-1])})
    return {o,at:V(0,0,0),box:[1.72,1.6],yaw:[0,0],tilt:.2,pose(p){g.rotation.y=mix(-4.1,-2.35,p); for(const[s,r,ph,w]of sats){const a=ph+w*p*3.2;s.position.set(r*Math.cos(a),0,r*Math.sin(a));s.rotation.y=-a}}}},
  async netra(){ // many scattered reports join into incidents, then into one briefing
    const o=new T.Group(),N=54,rnd=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(77),geo=new T.SphereGeometry(1,20,14),pts=[],hubs=[];for(let i=0;i<6;i++){const a=i/6*Math.PI*2+.3;hubs.push(V(Math.cos(a)*1.02,.28*Math.sin(i*2.4),Math.sin(a)*1.02))}
    const lines=[],join=(c,op)=>{const l=line([V(0,0,0),V(0,0,0)],c,.99);l.frustumCulled=false;l.op=op;o.add(l);lines.push(l);return l},set=(l,a,b,t)=>{const q=l.geometry.attributes.position;q.setXYZ(0,a.x,a.y,a.z);q.setXYZ(1,mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t));q.needsUpdate=true;l.material.opacity=l.op*Math.min(1,t*3);l.visible=t>.01}
    for(let i=0;i<N;i++){const odd=i%13==5,m=new T.Mesh(geo,mat(odd?'#e8832a':'#9ba1a7'));m.scale.setScalar(.03+rnd()*.028);const a=V((rnd()-.5)*4.3,(rnd()-.5)*2.1,(rnd()-.5)*3.4),h=hubs[i%6],b=h.clone().multiplyScalar(1.12).add(V((rnd()-.5)*1.05,(rnd()-.5)*1.0,(rnd()-.5)*1.05));if(odd)b.multiplyScalar(1.35);o.add(m);pts.push({m,a,b,h,odd,l:join(odd?'#e8832a':'#8b9197',odd?.35:.7)})}
    const hm=hubs.map(h=>{const m=new T.Mesh(geo,mat('#5b6066'));m.position.copy(h);o.add(m);return{m,h,l:join('#5b6066',1)}}),core=new T.Mesh(geo,mat('#e6e8e9',{roughness:.35}));o.add(core)
    return {o,at:V(0,0,0),box:[2.15,1.35],yaw:[-.5,.8],tilt:.24,pose(p){const e=ease(p,.18,.55),t=ease(p,.4,.62),u=ease(p,.52,.72);for(const q of pts){q.m.position.lerpVectors(q.a,q.b,e);set(q.l,q.m.position,q.h,t)}for(const h of hm){h.m.scale.setScalar(.001+.088*t);set(h.l,h.h,V(0,0,0),u)}core.scale.setScalar(.001+.24*u)}}}
}
function studio(){ // soft boxes for the reflections
  const s=new T.Scene(),q=(c,i,x,y,z,w,h)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)}
  s.background=new T.Color('#8d9196'); q('#fff',5,0,9,2,12,8);q('#fff',3,-9,3,4,5,9);q('#fff',2.4,8,2,7,5,8);q('#3a3d40',1,0,-8,0,20,20); const g=new T.PMREMGenerator(R),t=g.fromScene(s,.03).texture;g.dispose();return t}
class Stage{
  constructor(el){this.el=el;this.c=el.querySelector('canvas');this.x=this.c.getContext('2d');this.p=null;this.drag=0;this.cam=new T.PerspectiveCamera(26,1,.05,80);this.near=false;this.whole='whole' in el.dataset&&/sampati|vahak|astraq/.test(el.dataset.m) // small links to a project: the model stays in one piece
    // no zooming over a model: neither ctrl + wheel / trackpad pinch, nor a two-finger pinch
    this.c.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)e.preventDefault()},{passive:false}); this.c.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false}); this.c.addEventListener('gesturestart',e=>e.preventDefault())
    let sx=null,from=0; this.c.addEventListener('pointerdown',e=>{sx=e.clientX;from=this.drag;this.c.setPointerCapture(e.pointerId);el.classList.add('held')}); this.c.addEventListener('pointermove',e=>{if(sx!=null){this.drag=from+(e.clientX-sx)/170;wake()}}); for(const n of['pointerup','pointercancel'])this.c.addEventListener(n,()=>{sx=null;el.classList.remove('held')})}
  async load(){if(this.busy)return;this.busy=1;try{this.k=await MODELS[this.el.dataset.m]();this.k.zoom=1;const s=this.s=new T.Scene();s.environment=env;const l=new T.DirectionalLight('#fff',1.5);l.position.set(-3,8,5);this.turn=new T.Group();const c=this.k.at.clone();this.k.o.position.set(-c.x,0,-c.z);this.k.at.set(0,c.y,0);this.turn.add(this.k.o);s.add(l,this.turn);this.dirty=1;wake()}catch(e){this.el.classList.add('none');console.warn('model',this.el.dataset.m,e)}}
  want(){const r=this.el.getBoundingClientRect(),h=innerHeight; if(calm)return .7; return this.el.dataset.m=='lift'?clamp((scrollY||0)/Math.max(160,r.bottom+scrollY-h+40))*.62+.38:clamp((h-r.top)/(h+r.height))}
  draw(dt){const r=this.c.getBoundingClientRect(); if(!this.k||r.bottom<-60||r.top>innerHeight+60||!r.width)return false
    const w=this.want(); if(this.p==null)this.p=w; const d=w-this.p, ds=this.drag-(this.ds||0); if(Math.abs(d)<.0004&&Math.abs(ds)<.001&&!this.dirty)return false
    this.p=Math.abs(d)<.0004?w:this.p+d*(1-Math.exp(-dt*9)); this.ds=(this.ds||0)+ds*(1-Math.exp(-dt*16)); this.dirty=0
    const q=Math.min(devicePixelRatio||1,1.75),W=Math.round(r.width*q),H=Math.round(r.height*q),k=this.k; if(this.c.width!=W||this.c.height!=H){this.c.width=W;this.c.height=H}
    const S=R.domElement; if(S.width<W||S.height<H)R.setSize(Math.max(S.width,W),Math.max(S.height,H),false)
    k.a=W/H;k.pose(this.whole?Math.min(this.p,.28):this.p,k); this.turn.rotation.y=mix(k.yaw[0],k.yaw[1],this.p)+this.ds; const cam=this.cam,a=W/H,t=Math.tan(cam.fov*Math.PI/360),D=Math.max(k.box[1]/t,k.box[0]/(t*a))/k.zoom*1.04+k.box[0]*.35
    cam.aspect=a;cam.position.set(0,k.at.y+Math.sin(k.tilt)*D,Math.cos(k.tilt)*D);cam.lookAt(k.at);cam.updateProjectionMatrix(); this.s.environmentIntensity=root.dataset.theme=='dark'?1.15:.85
    R.setViewport(0,0,W,H);R.setScissor(0,0,W,H);R.clear();R.render(this.s,cam); this.x.clearRect(0,0,W,H);this.x.drawImage(S,0,S.height-H,W,H,0,0,W,H);this.el.classList.add('on'); return true}
}
let going=0,last=0; function tick(t){const dt=Math.min(.05,(t-last)/1000||.016);last=t;let more=false;for(const s of stages)more=s.draw(dt)||more;going=more?requestAnimationFrame(tick):0} function wake(){if(!going){last=performance.now();going=requestAnimationFrame(tick)}}
try{
  R=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'low-power'});R.setPixelRatio(1);R.setSize(16,16,false);R.setClearColor(0,0);R.autoClear=false;R.setScissorTest(true);R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.05;env=studio()
  const io=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);e.target.st.load()}}),{rootMargin:'900px 0px'})
  document.querySelectorAll('[data-m]').forEach(el=>{el.st=new Stage(el);stages.push(el.st);io.observe(el)})
  const all=()=>{stages.forEach(s=>s.dirty=1);wake()}; addEventListener('scroll',wake,{passive:true});addEventListener('resize',all);new MutationObserver(all).observe(root,{attributes:true,attributeFilter:['data-theme']})
  R.domElement.addEventListener('webglcontextlost',e=>e.preventDefault());R.domElement.addEventListener('webglcontextrestored',()=>{env=studio();stages.forEach(s=>s.s&&(s.s.environment=env));all()})
}catch(e){document.querySelectorAll('[data-m]').forEach(el=>el.classList.add('none'))}
