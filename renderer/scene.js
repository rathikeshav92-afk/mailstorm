import * as THREE from 'three';
import gsap from 'gsap';
import { Globe } from './globe.js';

// Band order from the top of the funnel to its foot. "keep" mail drifts free of the storm.
export const BANDS = ['promo', 'food', 'shopping', 'otp', 'reminder', 'spam', 'old'];
export const COLORS = { promo: '#ff4b2e', food: '#ffb800', shopping: '#ff7fb6', otp: '#19d695', reminder: '#7fe3ff', spam: '#14163a', old: '#b98a55', keep: '#ffffff' };

const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }`;

const FULL = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

const GRADE = `uniform vec3 uMood; uniform float uMoodAmt; vec3 grade(vec3 c){ return mix(c,uMood*(dot(c,vec3(.3,.5,.45))*1.9+.05),uMoodAmt); }`;

const SKY = `precision highp float; varying vec2 vUv; uniform float uTime,uStorm,uAspect,uBolt,uBoltX; uniform vec2 uEye,uMouse; uniform vec4 uGlobe; ${NOISE} ${GRADE}
void main(){
  vec2 p=(vUv-.5)*vec2(uAspect,1.);
  vec3 top=mix(vec3(.03,.15,.80),vec3(.02,.045,.40),uStorm), low=mix(vec3(.10,.44,1.),vec3(.06,.20,.88),uStorm);
  vec3 c=mix(low,top,smoothstep(-.15,1.,vUv.y+p.x*.12));
  // light spilling from the globe into the sky around it
  c+=vec3(.16,.42,.85)*exp(-max(length(p-uGlobe.xy)-uGlobe.z,0.)*4.2)*.55*uGlobe.w;
  // two cloud decks at different depths, wound around the eye of the storm
  float bolt=0.; vec2 e=p-uEye; float r=length(e*vec2(1.,1.7));
  for(int i=0;i<2;i++){
    float k=float(i); vec2 q=e+uMouse*(.03+.06*k); float a=uStorm*(1.5+k*.8)/(r+.35)+uStorm*uTime*.02*(1.+k); q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
    float t=uTime*(.018+.014*k);
    float n=fbm(q*(1.7+k*1.5)+vec2(t+k*9.,-t*.6)+fbm(q*(2.7+k)-t)*1.2);
    float cloud=smoothstep(.47,.88,n), shade=smoothstep(.45,.75,n);
    vec3 cc=mix(mix(vec3(.17,.46,1.),vec3(.42,.68,1.),shade),mix(vec3(.05,.10,.52),vec3(.13,.27,.80),shade),uStorm);
    c=mix(c,cc,cloud*(.60-.15*k+.15*uStorm)); bolt+=cloud;
  }
  // lightning: a forked line plus light inside the clouds
  float path=uBoltX+(fbm(vec2(p.y*3.2+uBoltX*20.,uBoltX*9.))-.5)*.55; float d=abs(p.x-path), fork=abs(p.x-path-(.45-vUv.y)*.55*step(vUv.y,.45)-(noise(vec2(p.y*14.,uBoltX*3.))-.5)*.08);
  float line=.0016/(d+.0012)+.0007/(fork+.0012)*step(vUv.y,.45);
  c+=uBolt*(min(line,1.6)*vec3(.75,.85,1.)+(.10+.22*bolt)*exp(-abs(p.x-uBoltX)*1.9)*vec3(.40,.55,1.));
  c*=1.-.30*smoothstep(.35,-.75,p.x)*(.6+uStorm*.4);
  gl_FragColor=vec4(grade(c),1.);
}`;

const MAIL_V = `
attribute vec4 aSeed; attribute float aBand;
uniform float uTime,uForm,uSort,uSuck,uKick,uSpin,uSize; uniform float uLive[8]; uniform vec3 uColor[8]; uniform float uFocus,uGuard,uDense,uTall;
varying vec2 vUv; varying vec3 vN,vTint; varying float vFade,vDark; varying vec3 vP;
mat3 rot(vec3 a,float t){ float c=cos(t),s=sin(t),k=1.-c; return mat3(a.x*a.x*k+c,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s, a.x*a.y*k-a.z*s,a.y*a.y*k+c,a.y*a.z*k+a.x*s, a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,a.z*a.z*k+c); }
void main(){
  vUv=uv; int b=int(aBand+.5); bool keep=aBand>6.5;
  float live=uLive[b], s=aSeed.x, t=uTime;
  // calm: a wide slow drift across the whole sky
  vec3 calm=vec3(mod(aSeed.y*30.+t*(.25+s*.35),30.)-15., (aSeed.z-.5)*13.+sin(t*.3+s*40.)*.5, (aSeed.w-.5)*14.-3.);
  // storm: a funnel, mixed at first and separated into bands once sorted
  float mixedH=fract(aSeed.z+t*.012*(.5+s)), bandH=1.-(aBand+.12+aSeed.z*.62)/7.;
  float h=mix(mixedH,bandH,uSort);
  h=mix(h,h*(1.-uSuck),step(aBand,6.5));
  float rad=(.45+pow(h,1.55)*4.0)*(1.+(aSeed.w-.5)*mix(.55,.26,uSort)); rad*=1.-uSuck*.93;
  float ang=aSeed.y*6.2832+uSpin*(1.9-h*1.1)*(.85+s*.3)+uSuck*uSuck*9.;
  float y=h*9.4-4.9-uSuck*uSuck*3.;
  vec3 axis=vec3(sin(t*.45+h*3.2)*.55*(1.-h*.5),0.,cos(t*.38+h*2.7)*.45);
  vec3 storm=axis+vec3(cos(ang)*rad,y+sin(ang*2.+s*9.)*.12,sin(ang)*rad);
  vec3 outer=vec3(cos(ang*.35)*(6.4+s*2.5),(aSeed.z-.4)*9.,sin(ang*.35)*(6.4+s*2.5));
  if(keep) storm=mix(storm,outer,uSort);
  float delay=clamp(uForm*1.6-s*.6,0.,1.); delay=delay*delay*(3.-2.*delay);
  vec3 c=mix(calm,storm,delay);
  c+=normalize(c+vec3(.01,1.,0.))*uKick*(1.+s*4.)*(keep?1.:.2);
  // paper: tumble, flutter and bend
  vec3 q=position; q.z+=sin(q.x*3.+t*5.+s*30.)*.07*(1.+delay*1.4)+q.x*q.x*.16*sin(t*2.3+s*12.);
  vec3 ax=normalize(aSeed.yzw-.5+vec3(.001));
  float sp=mix(.35,1.5,delay)*(.4+s);
  mat3 R=rot(ax,t*sp+s*50.);
  float face=mix(0.,.62,uSort)*(keep?0.:1.);
  mat3 A=mat3(-sin(ang),0.,cos(ang), 0.,1.,0., cos(ang),0.,sin(ang));
  vec3 lp=mix(R*q,A*q,face); vec3 ln=mix(R*vec3(0,0,1),A*vec3(0,0,1),face);
  float focus=uFocus<0.?1.:(abs(uFocus-aBand)<.5?1.28:.72);
  float size=uSize*(.75+s*.5)*live*focus*(keep?1.:1.-uSuck*.75);
  size*=smoothstep(0.,.12,uDense-fract(s*7.31)+.06*step(.99,uDense)*2.);
  // keep the paper out from behind the text and the title bar
  vec4 cp=projectionMatrix*modelViewMatrix*vec4(c,1.); vec2 nd=cp.xy/max(cp.w,.01);
  size*=mix(1.,uTall>.5?smoothstep(-.12,.10,nd.y):smoothstep(.06,.28,nd.x),uGuard*(uTall>.5?1.:1.-delay))*(1.-smoothstep(.74,.86,nd.y));
  vec4 mv=modelViewMatrix*vec4(c+lp*size,1.);
  vP=mv.xyz; vN=normalize(normalMatrix*ln); vTint=uColor[b]; vDark=b==5?1.:0.;
  vFade=smoothstep(31.,14.5,-mv.z-uTall*12.);
  gl_Position=projectionMatrix*mv;
}`;

const MAIL_F = `precision highp float; varying vec2 vUv; varying vec3 vN,vTint,vP; varying float vFade,vDark; uniform float uTintAmt,uFlash,uStorm; ${GRADE}
float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a,w+a,abs(d)); }
void main(){
  vec2 u=vUv, e=min(u,1.-u)*vec2(1.5,1.); float edge=min(e.x,e.y);
  vec3 paper=vec3(.975,.98,1.);
  vec3 body=mix(paper,vTint,uTintAmt*mix(.66,1.,vDark));
  // airmail border: slanted stripes in the category colour
  float st=fract((u.x*1.5+u.y)*6.); float aw=fwidth((u.x*1.5+u.y)*6.);
  float stripe=smoothstep(0.,aw,st)*(1.-smoothstep(.5,.5+aw,st));
  float rim=1.-smoothstep(.085,.085+fwidth(edge),edge);
  vec3 ink=mix(vec3(.07,.22,.9),vTint,uTintAmt); if(vDark>.5) ink=mix(ink,vec3(1.,.29,.18),uTintAmt);
  vec3 col=mix(body,ink,rim*stripe);
  if(gl_FrontFacing){ // flap and seal
    float f=u.y-(1.-abs(u.x-.5)*1.15); col=mix(col,col*.72,line(f+.09,.012)*(1.-rim)); col*=1.-.07*step(0.,f+.09);
    float sd=length((u-vec2(.5,.84-.33))*vec2(1.5,1.)); col=mix(col,ink,1.-smoothstep(.075,.075+fwidth(sd),sd));
  } else { // stamp and address lines
    vec2 sP=u-vec2(.2,.74); float stamp=step(abs(sP.x),.075)*step(abs(sP.y),.13); col=mix(col,ink,stamp);
    float l=step(.4,u.x)*step(u.x,.8)*(line(u.y-.46,.017)+line(u.y-.36,.017)+line(u.y-.26,.017)*step(u.x,.65)); col=mix(col,col*.6,min(l,1.));
  }
  vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); float d=dot(n,normalize(vec3(-.35,.8,.6)));
  float light=.80+.30*smoothstep(-.4,.9,d); col*=light*mix(vec3(1.),vec3(.86,.9,1.06),uStorm);
  col+=pow(max(dot(reflect(normalize(vP),n),normalize(vec3(-.35,.8,.6))),0.),18.)*.25;
  col=mix(grade(mix(vec3(.10,.34,.98),vec3(.05,.14,.66),uStorm)),col,.16+.84*vFade)+uFlash*.35;
  gl_FragColor=vec4(col,1.);
}`;

const POST = `precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform float uAspect,uWave,uWaveAmp,uAb,uFlash,uTime; uniform vec2 uEye;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
void main(){
  vec2 a=vec2(uAspect,1.), d=(vUv-uEye)*a; float r=length(d); vec2 dir=d/max(r,.001)/a;
  float w=(r-uWave)/.13; float ring=exp(-w*w)*uWaveAmp; vec2 uv=vUv-dir*ring*.10*sign(w+.2);
  float ab=.0009+uAb*.014*r+ring*.012;
  vec3 c=vec3(texture2D(tMap,uv+dir*ab).r,texture2D(tMap,uv).g,texture2D(tMap,uv-dir*ab).b);
  c+=ring*vec3(.35,.5,.8)+uFlash*vec3(.75,.82,1.)*(.55+.45*exp(-r*2.));
  c*=1.-.16*dot(vUv-.5,vUv-.5)*2.; c+=(h(vUv+fract(uTime))-.5)*.022;
  // muted on purpose: less colour and less light, easier to look at for long
  c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,.74)*.72;
  gl_FragColor=vec4(c,1.);
}`;

// Section moods tint the whole sky. "storm" stays pure cobalt.
const MOODS = { storm: [0, 0, 0, 0], review: [.05, .46, .70, .78], history: [.58, .18, .50, .82], tags: [.58, .20, .09, .86], rules: [.04, .50, .44, .80] };

const palette = () => [...BANDS, 'keep'].map(k => { const c = new THREE.Color(); c.setStyle(COLORS[k], THREE.LinearSRGBColorSpace); return c; });
function envelopes(n, vertexShader, uniforms) {
  const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1.5, 1, 5, 2);
  g.index = p.index; g.attributes.position = p.attributes.position; g.attributes.uv = p.attributes.uv; g.instanceCount = n;
  const seed = new Float32Array(n * 4).map(() => Math.random()), band = new Float32Array(n).map((_, i) => i % 9 === 8 ? 7 : i % 9 % 7);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.setAttribute('aBand', new THREE.InstancedBufferAttribute(band, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader, fragmentShader: MAIL_F, uniforms, side: THREE.DoubleSide }));
  m.frustumCulled = false; return m;
}

export class Scene {
  constructor(canvas, reduced) {
    this.reduced = reduced;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false;
    this.cam = new THREE.PerspectiveCamera(42, 1, .1, 60);
    this.eye = new THREE.Vector2(.66, .42);
    this.s = { form: 0, sort: 0, suck: 0, kick: 0, storm: 0, flash: 0, tint: 0, ab: 0, wave: 0, amp: 0, speed: 1, shake: 0, focus: -1, guard: 1, dense: .13, cx: -3.9, cy: 1, cz: 15, ty: -.1, gx: .50, gy: -.02, gr: .68 };
    this.u = {
      uTime: { value: 0 }, uAspect: { value: 1 }, uEye: { value: this.eye }, uStorm: { value: 0 }, uFlash: { value: 0 },
      uForm: { value: 0 }, uSort: { value: 0 }, uSuck: { value: 0 }, uKick: { value: 0 }, uSpin: { value: 0 }, uSize: { value: .40 }, uFocus: { value: -1 }, uGuard: { value: 1 }, uDense: { value: .13 }, uTall: { value: 0 }, uTintAmt: { value: 0 },
      uLive: { value: Array(8).fill(1) }, uColor: { value: palette() },
      uMood: { value: new THREE.Vector3() }, uMoodAmt: { value: 0 }, uBolt: { value: 0 }, uBoltX: { value: 0 }, uMouse: { value: new THREE.Vector2() }, uGlobe: { value: new THREE.Vector4() },
      uWave: { value: 0 }, uWaveAmp: { value: 0 }, uAb: { value: 0 }, tMap: { value: null },
    };
    const quad = (frag, extra = {}) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: frag, uniforms: this.u, depthTest: false, depthWrite: false, ...extra }))); s.children[0].frustumCulled = false; return s; };
    this.sky = quad(SKY); this.post = quad(POST);
    this.skyRT = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
    this.mainRT = new THREE.WebGLRenderTarget(2, 2, { samples: 4 });
    this.copyU = { tMap: { value: this.skyRT.texture } };
    this.copy = quad('varying vec2 vUv; uniform sampler2D tMap; void main(){ gl_FragColor=texture2D(tMap,vUv); }', { uniforms: this.copyU });
    this.mail = new THREE.Scene(); this.mail.add(envelopes(2600, MAIL_V, this.u));
    this.globe = new Globe(this.u);
    this.t = 0; this.spin = 0; this.quality = Math.min(devicePixelRatio, 1.5); this.slow = 0;
    addEventListener('resize', () => this.resize()); this.resize();
    if (this.tall) { Object.assign(this.s, { cx: .9, cy: -2.6, cz: 27.5, ty: -4.1, gx: 0, gy: .37, gr: .40, dense: .2 }); }
    addEventListener('pointermove', e => { this.px = e.clientX / innerWidth - .5; this.py = e.clientY / innerHeight - .5; });
    this.px = this.py = this.lx = this.ly = 0; this.last = performance.now();
    r.setAnimationLoop(n => this.frame(n));
  }
  resize() {
    const w = innerWidth, h = innerHeight, q = this.quality;
    if (w === this.w && h < this.h && h > this.h * .4 && document.activeElement?.matches('input')) return; // the phone's keyboard is open
    this.w = w; this.h = h; this.tall = w < h; this.u.uTall.value = +this.tall;
    this.r.setPixelRatio(q); this.r.setSize(w, h, false);
    this.mainRT.setSize(w * q | 0, h * q | 0); this.skyRT.setSize(w * .55 | 0, h * .55 | 0);
    this.cam.aspect = this.u.uAspect.value = w / h; this.cam.updateProjectionMatrix();
  }
  frame(now) {
    const ms = now - this.last; this.last = now;
    if (document.hidden) return;
    const dt = Math.min(ms / 1000, .05), s = this.s, u = this.u, k = this.reduced ? .12 : 1;
    // Lower the resolution on machines that cannot keep up.
    this.slow = this.slow * .97 + (ms > 24 && ms < 200 ? .03 : 0);
    if (this.slow > .6 && this.quality > .7) { this.quality *= .8; this.slow = 0; this.resize(); }
    this.t += dt * k; this.spin += dt * k * s.speed * (.35 + s.form * .55);
    u.uTime.value = this.t; u.uSpin.value = this.spin; u.uForm.value = s.form; u.uSort.value = s.sort; u.uSuck.value = s.suck; u.uKick.value = s.kick;
    u.uStorm.value = s.storm; u.uFlash.value = s.flash; u.uTintAmt.value = s.tint; u.uAb.value = s.ab; u.uWave.value = s.wave; u.uWaveAmp.value = s.amp; u.uFocus.value = s.focus; u.uGuard.value = s.guard; u.uDense.value = s.dense;
    this.lx += (this.px - this.lx) * .04; this.ly += (this.py - this.ly) * .04;
    u.uMouse.value.set(this.lx * k, -this.ly * k);
    if (!this.reduced && s.storm > .6 && this.t > (this.nextBolt ?? 0)) this.strike();
    const j = () => (Math.random() - .5) * s.shake;
    this.cam.position.set(s.cx + this.lx * 1.4 * k + j(), s.cy - this.ly * .9 * k + j(), s.cz);
    this.cam.lookAt(s.cx, s.ty, 0); this.cam.updateMatrixWorld();
    const e = new THREE.Vector3(0, -1, 0).project(this.cam); this.eye.set(e.x * .5 + .5, e.y * .5 + .5);
    const r = this.r, show = 1 - .62 * Math.min(s.storm, 1), A = u.uAspect.value;
    u.uGlobe.value.set(s.gx * A / 2, s.gy / 2, s.gr / 2, show);
    this.globe.update(dt * k, { x: s.gx, y: s.gy, r: s.gr, show, rush: s.storm }, u.uMouse.value, this.mainRT.height, A);
    r.setRenderTarget(this.skyRT); r.render(this.sky, this.cam);
    r.setRenderTarget(this.mainRT); r.clear(); r.render(this.copy, this.cam); r.render(this.globe.scene, this.globe.cam); r.clearDepth(); r.render(this.mail, this.cam);
    u.tMap.value = this.mainRT.texture; r.setRenderTarget(null); r.render(this.post, this.cam);
    this.onFrame?.();
  }
  /** Screen position of a band's outer edge, for its label. */
  anchor(i) {
    const h = 1 - (i + .43) / 7, y = h * 9.4 - 4.9, rad = .45 + h ** 1.55 * 4.0;
    const v = new THREE.Vector3(rad * .82 + Math.sin(this.t * .45 + h * 3.2) * .55 * (1 - h * .5), y, .6).project(this.cam);
    return [(v.x * .5 + .5) * innerWidth, (-v.y * .5 + .5) * innerHeight];
  }
  to(v, d = 1.4, ease = 'expo.out', at) { return gsap.to(this.s, { ...v, duration: this.reduced ? .01 : d, ease, overwrite: 'auto' }); }
  live(counts) { [...BANDS, 'keep'].forEach((k, i) => gsap.to(this.u.uLive.value, { [i]: !counts || k === 'keep' || counts[k] ? 1 : 0, duration: .9, ease: 'power3.out' })); }

  calm(dense = this.tall ? .2 : .13) { this.live(); this.to({ dense, form: 0, sort: 0, storm: 0, tint: 0, speed: 1, suck: 0, ab: 0 }, 2.2, 'power3.inOut'); }
  gather() { this.live(); this.to({ dense: 1, form: 1, storm: 1, speed: 2.6, sort: 0, tint: 0, ab: .25 }, 2.4, 'power2.inOut'); }
  tintTo(v) { this.to({ tint: v }, .4, 'none'); }
  sorted(counts) { this.live(counts); this.to({ form: 1, storm: .75, sort: 1, tint: 1, speed: .8, ab: 0 }, 2, 'expo.inOut'); }
  strike() {
    this.nextBolt = this.t + 4 + Math.random() * 6;
    this.u.uBoltX.value = .05 + Math.random() * .75;
    gsap.fromTo(this.u.uBolt, { value: 1 }, { value: 0, duration: .9, ease: 'power2.out' });
  }
  view(name) {
    const [x, y, z, w] = MOODS[name];
    if (w) this.u.uMood.value.set(x, y, z);
    gsap.to(this.u.uMoodAmt, { value: w, duration: this.reduced ? .01 : 1.3, ease: 'power2.inOut' });
    const v = { storm: { cx: -3.9, cy: 1, cz: 15.6, ty: .1, guard: 1, gx: .50, gy: -.02, gr: .68 }, review: { cx: -4.9, cy: -2.4, cz: 11.5, ty: 1.2, guard: 0, gx: .1, gy: .1, gr: 1.1 }, history: { cx: 3, cy: 8.5, cz: 12.5, ty: -1, guard: 0, gx: -.52, gy: -.06, gr: .60 }, tags: { cx: 4.4, cy: 5, cz: 11, ty: .4, guard: 0, gx: -.52, gy: -.06, gr: .60 }, rules: { cx: 5.4, cy: -.5, cz: 13, ty: 1, guard: 0, gx: -.52, gy: -.06, gr: .60 } }[name];
    // Upright phones: the scene sits in the top half, with the words below it.
    this.to(this.tall ? { ...v, cx: name === 'storm' ? .9 : v.cx * .3, cy: -2.6, cz: 27.5, ty: -4.1, gx: 0, gy: .37, gr: .40, guard: name === 'storm' ? 1 : 0 } : v, 1, 'power3.out');
  }
  /** The big moment: the storm tightens, falls through its foot, and breaks. */
  async collapse(work) {
    const s = this.s;
    if (this.reduced) { const r = await work; this.calm(.1); return r; }
    gsap.to(s, { speed: 7, ab: .5, shake: .05, storm: 1.15, duration: 1.1, ease: 'power2.in' });
    const [r] = await Promise.all([work, new Promise(ok => setTimeout(ok, 1100))]);
    await gsap.timeline()
      .to(s, { suck: 1, shake: .16, ab: 1.4, duration: 1.05, ease: 'power3.in' })
      .set(s, { wave: 0, amp: 1, flash: .85, shake: .3 })
      .to(s, { wave: 2.4, duration: 1.7, ease: 'power2.out' }, '<')
      .to(s, { amp: 0, duration: 1.6, ease: 'power1.in' }, '<')
      .to(s, { flash: 0, duration: .9, ease: 'power3.out' }, '<')
      .to(s, { kick: 1.6, duration: .7, ease: 'expo.out' }, '<')
      .to(s, { storm: 0, ab: 0, shake: 0, speed: 1, duration: 1.4, ease: 'power3.out' }, '<');
    this.live({}); 
    gsap.to(s, { kick: 0, form: 0, duration: 2.6, ease: 'power2.inOut' });
    gsap.delayedCall(2.7, () => { Object.assign(s, { suck: 0, sort: 0, dense: .1 }); });
    return r;
  }
  relax() { this.to({ speed: .8, ab: 0, shake: 0, storm: .75 }, .8); }
}
