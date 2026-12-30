import * as THREE from 'three';
import { LAND, LAND_POINTS } from './land.js';

const RAD = Math.PI / 180;
const at = (lat, lon) => new THREE.Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD));
const CITIES = [[28.6, 77.2], [19, 72.8], [51.5, -.1], [40.7, -74], [37.4, -122], [35.7, 139.7], [-33.9, 151.2], [-23.5, -46.6], [6.5, 3.4], [25.2, 55.3], [1.3, 103.8], [52.5, 13.4], [-26.2, 28], [30, 31.2], [22.3, 114.2], [55.7, 37.6]].map(c => at(...c));
const ROUTES = [[0, 2], [0, 10], [1, 9], [1, 12], [0, 5], [1, 13], [2, 3], [3, 4], [4, 5], [5, 6], [10, 6], [7, 3], [7, 8], [8, 11], [9, 11], [0, 15], [12, 9], [14, 0], [14, 5], [2, 8]];

const HEAD = `uniform float uShow; uniform vec3 uMood; uniform float uMoodAmt;
vec3 grade(vec3 c){ return mix(c,uMood*(dot(c,vec3(.3,.5,.45))*1.9+.05),uMoodAmt); }`;

/** The world's mail in motion: a dotted globe with envelopes flying between cities. */
export class Globe {
  constructor(shared) {
    this.cam = new THREE.PerspectiveCamera(30, 1, .1, 40); this.cam.position.z = 10;
    this.scene = new THREE.Scene(); this.ball = new THREE.Group(); this.scene.add(this.ball);
    this.time = 0;
    this.u = { uShow: { value: 1 }, uT: { value: 0 }, uPx: { value: 1 }, uMood: shared.uMood, uMoodAmt: shared.uMoodAmt };
    const mat = (vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: `precision highp float; ${HEAD}\n${fragmentShader}`, uniforms: this.u, transparent: true, ...extra });

    // The ocean: dark glass with a lit rim and faint latitude and longitude lines.
    this.ball.add(new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), mat(
      'varying vec3 vN,vV,vO; void main(){ vO=position; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
      `varying vec3 vN,vV,vO; const float P=3.14159265;
      float grid(float v,float n){ float x=v*n; return 1.-smoothstep(0.,1.4,abs(fract(x-.5)-.5)/max(fwidth(x),.0001)); }
      void main(){ float f=1.-max(dot(vN,vV),0.); float lit=.5+.5*dot(vN,normalize(vec3(-.5,.7,.5)));
        vec3 o=normalize(vO); float la=asin(o.y)/P, lo=atan(o.x,o.z)/P;
        float g=max(grid(la,12.),grid(lo,12.)*smoothstep(.98,.8,abs(o.y)))*step(.02,1.-abs(lo));
        vec3 c=mix(vec3(.015,.05,.36),vec3(.04,.17,.72),lit)+g*vec3(.10,.22,.45)*.55+pow(f,2.6)*vec3(.35,.70,1.);
        gl_FragColor=vec4(grade(c),uShow*(.93-.35*smoothstep(.93,1.,f))); }`)));

    // Land, as evenly spread dots.
    const raw = atob(LAND), pts = [];
    for (let i = 0; i < LAND_POINTS; i++) if (raw.charCodeAt(i >> 3) >> (i & 7) & 1) pts.push(...at(Math.asin(1 - 2 * (i + .5) / LAND_POINTS) / RAD, (i * 137.50776405) % 360 - 180).multiplyScalar(1.004));
    const land = new THREE.BufferGeometry(); land.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.ball.add(new THREE.Points(land, mat(
      'uniform float uPx,uT; varying float vA; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*position); float z=dot(n,normalize(-m.xyz)); vA=smoothstep(.0,.55,z)*(.72+.28*sin(uT*1.4+position.x*9.+position.y*13.)); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(.55+.45*z); }',
      'varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=1.-smoothstep(.38,.5,d); if(a*vA<.01) discard; gl_FragColor=vec4(grade(vec3(.90,1.,1.12)),a*vA*uShow); }', { depthWrite: false })));

    // Routes, each with a pulse that runs with its envelope.
    this.routes = ROUTES.map(([a, b], i) => {
      const A = CITIES[a], B = CITIES[b], ang = A.angleTo(B), lift = .10 + ang * .20;
      const point = t => { const s = Math.sin(ang); return A.clone().multiplyScalar(Math.sin((1 - t) * ang) / s).addScaledVector(B, Math.sin(t * ang) / s).normalize().multiplyScalar(1.005 + lift * Math.sin(Math.PI * t)); };
      const curve = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, k) => point(k / 24)));
      const m = mat('varying float vT; void main(){ vT=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        'varying float vT; uniform float uAt; void main(){ float d=uAt-vT; float tail=d>0.?exp(-d*7.):0.; vec3 c=mix(vec3(.30,.62,1.),vec3(1.,.42,.28),tail); gl_FragColor=vec4(mix(grade(c),c,tail*.8),uShow*(.22+.78*tail)*smoothstep(0.,.04,vT)*smoothstep(1.,.96,vT)); }', { depthWrite: false });
      m.uniforms = { ...this.u, uAt: { value: 0 } };
      this.ball.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, .0055, 5), m));
      return { point, m, off: (i * .618) % 1, rate: .15 / (.5 + ang * .55) };
    });
    // City lights.
    const spots = new THREE.BufferGeometry(); spots.setAttribute('position', new THREE.Float32BufferAttribute(CITIES.flatMap(c => [...c.clone().multiplyScalar(1.01)]), 3));
    this.ball.add(new THREE.Points(spots, mat(
      'uniform float uPx,uT; varying float vA,vR; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vA=smoothstep(.05,.4,dot(normalize(normalMatrix*position),normalize(-m.xyz))); vR=fract(uT*.45+position.x*3.7+position.z*2.1); gl_Position=projectionMatrix*m; gl_PointSize=uPx*7.; }',
      'varying float vA,vR; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=1.-smoothstep(.16,.24,d); a+=(1.-smoothstep(.0,.10,abs(d-.25-vR*.7)))*(1.-vR)*.8; if(a*vA<.01) discard; gl_FragColor=vec4(vec3(1.,.80,.30),min(a,1.)*vA*uShow); }', { depthWrite: false })));

    // The envelopes. They always face the viewer, so they read as mail at this size.
    this.mail = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1), mat(
      'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      `varying vec2 vUv; void main(){ vec2 u=vUv,e=min(u,1.-u)*vec2(1.5,1.); float edge=min(e.x,e.y); float s=step(.5,fract((u.x*1.5+u.y)*4.)); vec3 k=mix(vec3(.07,.22,.9),vec3(1.,.29,.18),step(.5,u.x));
        vec3 c=mix(vec3(1.),k,s*(1.-step(.11,edge))); float f=abs(u.y-(.93-(.5-abs(u.x-.5))*1.05)); c=mix(c,vec3(.10,.18,.55),(1.-smoothstep(.03,.03+fwidth(u.y)*1.5,f))*step(.11,edge)); gl_FragColor=vec4(c,uShow); }`, { side: THREE.DoubleSide }), ROUTES.length);
    this.mail.frustumCulled = false; this.scene.add(this.mail);
    this.dummy = new THREE.Object3D();
  }
  /** x and y run from -1 to 1 across the window; r is a share of half its height. */
  update(dt, { x, y, r, show, rush }, mouse, height, aspect) {
    const half = 10 * Math.tan(15 * RAD), b = this.ball;
    this.cam.aspect = aspect; this.cam.updateProjectionMatrix();
    this.time += dt * (1 + rush * 2.5); this.u.uT.value = this.time; this.u.uShow.value = show;
    b.position.set(x * half * aspect, y * half, 0); b.scale.setScalar(r * half);
    b.rotation.set(.38 - mouse.y * .5, -62 * RAD + this.time * .06 + mouse.x * .7, 0); b.updateMatrixWorld();
    this.u.uPx.value = Math.max(2, r * height * .0125);
    this.routes.forEach((o, i) => {
      const t = (o.off + this.time * o.rate) % 1, d = this.dummy; o.m.uniforms.uAt.value = t;
      const p = b.localToWorld(o.point(t)), q = b.localToWorld(o.point(Math.min(t + .02, 1)));
      d.position.copy(p); d.rotation.set(0, 0, THREE.MathUtils.clamp((q.y - p.y) * 6 * Math.sign(q.x - p.x || 1), -.5, .5));
      d.scale.setScalar(b.scale.x * .105 * Math.min(1, t * 9, (1 - t) * 9)); d.updateMatrix(); this.mail.setMatrixAt(i, d.matrix);
    });
    this.mail.instanceMatrix.needsUpdate = true;
  }
}
