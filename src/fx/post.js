import * as THREE from 'three';

const VS = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const DEPTH = 'uniform float cn,cf;float lin(float d){float z=d*2.-1.;return 2.*cn*cf/(cf+cn-z*(cf-cn));}';

export class Post {
  constructor(renderer) {
    this.r = renderer; this.ao = true;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.quad); this.c = new THREE.Camera();
    const sm = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;' + fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, ...o });
    this.mAO = sm(`${DEPTH} uniform sampler2D tD;uniform vec2 px;uniform vec2 tanF;
vec3 vp(vec2 u){float z=lin(texture2D(tD,u).r);return vec3((u*2.-1.)*tanF*z,-z);}
void main(){vec3 p=vp(vUv);if(-p.z>70.){gl_FragColor=vec4(1.,-p.z,0.,1.);return;}
 vec3 r=vp(vUv+vec2(px.x,0.))-p,l=p-vp(vUv-vec2(px.x,0.)),t=vp(vUv+vec2(0.,px.y))-p,b=p-vp(vUv-vec2(0.,px.y));
 vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
 float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831;float R=.9+.02*-p.z;float o=0.;
 for(int i=0;i<14;i++){float f=(float(i)+.5)/14.;float an=a+float(i)*2.39996;vec2 q=vec2(cos(an),sin(an))*sqrt(f)*R/(tanF*-p.z)*.5;
  vec3 d=vp(vUv+q)-p;float L=length(d);o+=max(0.,dot(n,d)/L-.08)*smoothstep(R*1.6,0.,L);}
 gl_FragColor=vec4(clamp(1.-o/14.*2.6,0.,1.),-p.z,0.,1.);}`, { tD: null, px: new THREE.Vector2(), tanF: new THREE.Vector2(), cn: 0.1, cf: 200 });
    this.mBlur = sm(`uniform sampler2D t;uniform vec2 px;void main(){vec2 c=texture2D(t,vUv).rg;float s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 q=texture2D(t,vUv+(vec2(x,y)+.5)*px).rg;float k=exp(-abs(q.g-c.g)*3.)+1e-4;s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`, { t: null, px: new THREE.Vector2() });
    this.mPre = sm(`uniform sampler2D t,tAO;uniform float ao;void main(){vec3 c=min(texture2D(t,vUv).rgb,vec3(40.));float l=max(c.r,max(c.g,c.b));float a=mix(1.,texture2D(tAO,vUv).r,ao*smoothstep(2.,.8,l));c*=mix(vec3(a),vec3(1.),0.)*mix(vec3(1.),vec3(1.05,1.,.97),1.-a);gl_FragColor=vec4(c,1.);}`, { t: null, tAO: null, ao: 1 });
    this.mDof = sm(`${DEPTH} uniform sampler2D t,tD;uniform vec2 px;uniform float focus,ap,mx;
float coc(float d){return clamp(abs(1./focus-1./d)*ap,0.,1.)*mx;}
void main(){float cd=lin(texture2D(tD,vUv).r),cs=coc(cd);vec3 col=texture2D(t,vUv).rgb;float tot=1.,rad=1.5;float an=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.28;
 for(int i=0;i<80;i++){if(rad>=mx)break;an+=2.39996323;vec2 q=vUv+vec2(cos(an),sin(an))*px*rad;vec3 s=min(texture2D(t,q).rgb,vec3(14.));float sd=lin(texture2D(tD,q).r),ss=coc(sd);if(sd>cd)ss=clamp(ss,0.,cs*2.);
  float m=smoothstep(rad-.5,rad+.5,ss);col+=mix(col/tot,s,m);tot+=1.;rad+=1.5/rad*1.1;}
 gl_FragColor=vec4(col/tot,1.);}`, { t: null, tD: null, px: new THREE.Vector2(), focus: 5, ap: 0, mx: 14, cn: 0.1, cf: 200 });
    this.mDown = sm(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 S(float x,float y){vec3 c=texture2D(t,vUv+vec2(x,y)*px).rgb;if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.2,l);c/=1.+l*.06;}return c;}
void main(){vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),e=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),k=S(1.,1.),l=S(-1.,-1.),m=S(1.,-1.);gl_FragColor=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);}`, { t: null, px: new THREE.Vector2(), first: 0 });
    this.mUp = sm(`uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 s=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=texture2D(t,vUv+vec2(x,y)*px).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(s/16.*k,1.);}`, { t: null, px: new THREE.Vector2(), k: 1 }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mFin = sm(`uniform sampler2D t,tB;uniform float time,exposure,bloom,ca,vig,flash,impact,fade,sat,speed;uniform vec3 tint;uniform vec2 res;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec3 c;vec2 o=d*(ca*(.25+r2*2.));
 c.r=texture2D(t,vUv-o).r;c.g=texture2D(t,vUv).g;c.b=texture2D(t,vUv+o).b;
 if(speed>.01){vec3 s=c;for(int i=1;i<7;i++)s+=texture2D(t,vUv-d*float(i)*.012*speed*smoothstep(.05,.4,r2*2.)).rgb;c=s/7.;}
 c+=texture2D(tB,vUv).rgb*bloom;c*=exposure*tint;
 c=aces(c*1.15);float l=dot(c,vec3(.2126,.7152,.0722));
 c=mix(vec3(l),c,sat);c=mix(c,c*vec3(.93,.99,1.1)+vec3(.0,.004,.014),(1.-smoothstep(0.,.45,l))*.75);c=mix(c,c*vec3(1.05,1.,.93),smoothstep(.4,1.,l)*.7);
 c*=1.-vig*smoothstep(.12,.62,r2*1.35);
 if(impact>0.){float a=atan(d.y,d.x);float ln=step(.72,h(vec2(floor(a*42.),floor(time*30.))))*smoothstep(.06,.4,r2*1.6);float q=smoothstep(.16,.24,l);vec3 im=mix(vec3(.96,.93,.88),vec3(.05,.02,.03),q);im=mix(im,vec3(.85,.08,.05),ln*.9);c=mix(c,im,impact);}
 c=pow(c,vec3(1./2.2));c+=(h(gl_FragCoord.xy+fract(time)*91.)-.5)*.028;c=mix(c,vec3(1.,.97,.92),flash);c*=1.-fade;gl_FragColor=vec4(c,1.);}`,
    { t: null, tB: null, time: 0, exposure: 1.1, bloom: 0.62, ca: 0.0, vig: 0.75, flash: 0, impact: 0, fade: 0, sat: 1.08, speed: 0, tint: new THREE.Color(1, 1, 1), res: new THREE.Vector2() });
    this.p = { focus: 6, ap: 0, mx: 12, ca: 0.004, flash: 0, impact: 0, fade: 0, speed: 0, sat: 1.08, exposure: 1.1, tint: new THREE.Color(1, 1, 1) };
  }

  size(w, h) {
    this.w = w; this.h = h; this.targets?.forEach((t) => t.dispose()); const H = THREE.HalfFloatType, o = { type: H, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(w, h, { type: H, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.a = new THREE.WebGLRenderTarget(w, h, o); this.b = new THREE.WebGLRenderTarget(w, h, o);
    const aw = w >> 1, ah = h >> 1; this.ao1 = new THREE.WebGLRenderTarget(aw, ah, { ...o, format: THREE.RGFormat }); this.ao2 = this.ao1.clone();
    this.mips = []; let x = w >> 1, y = h >> 1; for (let i = 0; i < 6 && y > 6; i++) { this.mips.push(new THREE.WebGLRenderTarget(x, y, o)); x >>= 1; y >>= 1; }
    this.targets = [this.main, this.a, this.b, this.ao1, this.ao2, ...this.mips];
  }

  _q(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.s, this.c); }

  render(scene, cam, time) {
    const r = this.r, p = this.p, D = this.main.depthTexture; r.autoClear = true;
    r.setRenderTarget(this.main); r.render(scene, cam);
    const shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false;
    if (this.ao) {
      const u = this.mAO.uniforms, t = Math.tan((cam.fov * Math.PI) / 360); u.tD.value = D; u.px.value.set(1 / this.w, 1 / this.h); u.tanF.value.set(t * cam.aspect, t); u.cn.value = cam.near; u.cf.value = cam.far; this._q(this.mAO, this.ao1);
      this.mBlur.uniforms.t.value = this.ao1.texture; this.mBlur.uniforms.px.value.set(1 / this.ao1.width, 1 / this.ao1.height); this._q(this.mBlur, this.ao2);
    }
    let u = this.mPre.uniforms; u.t.value = this.main.texture; u.tAO.value = this.ao2.texture; u.ao.value = this.ao ? 0.9 : 0; this._q(this.mPre, this.a); let src = this.a;
    if (p.ap > 0.01) { u = this.mDof.uniforms; u.t.value = this.a.texture; u.tD.value = D; u.px.value.set(1 / this.w, 1 / this.h); u.focus.value = p.focus; u.ap.value = p.ap; u.mx.value = (p.mx * this.h) / 900; u.cn.value = cam.near; u.cf.value = cam.far; this._q(this.mDof, this.b); src = this.b; }
    let prev = src; this.mips.forEach((m, i) => { u = this.mDown.uniforms; u.t.value = prev.texture; u.px.value.set(1 / prev.width, 1 / prev.height); u.first.value = i ? 0 : 1; this._q(this.mDown, m); prev = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { u = this.mUp.uniforms; u.t.value = this.mips[i].texture; u.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); u.k.value = 0.72; this._q(this.mUp, this.mips[i - 1]); }
    u = this.mFin.uniforms; u.t.value = src.texture; u.tB.value = this.mips[0].texture; u.time.value = time % 100; for (const k of ['ca', 'flash', 'impact', 'fade', 'speed', 'sat', 'exposure']) u[k].value = p[k]; u.tint.value.copy(p.tint);
    r.setRenderTarget(null); this.quad.material = this.mFin; r.render(this.s, this.c); r.shadowMap.autoUpdate = shadows;
  }
}
