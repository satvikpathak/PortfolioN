/**
 * Intro centrepiece: a thick, twisted silver band, raymarched with soft studio light, shown out of focus. Where the
 * pointer passes, a small GPU fluid carries a mask that brings the same band into sharp focus, with splashy edges
 * that melt back into blur over a second or so. Film grain sits on a second canvas. Plain WebGL1.
 *
 * Each frame: the band is drawn sharp into a texture; a dual-filter blur pyramid (down then up, half resolution and
 * below) makes the out-of-focus copy; the fluid (half-float velocity and dye, splat / advect / Jacobi pressure) moves
 * the dye; the last pass mixes blurred to sharp by the dye, bending the sharp copy a little along the flow. Without
 * half-float targets the fluid is skipped and a soft spot simply follows the pointer.
 */
const VS = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}";

const BAND = `precision highp float;varying vec2 v;
uniform vec2 R;uniform float T,S;uniform vec2 M;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float map(vec3 p){
 p.xy*=rot(.62+T*.03+M.x*.1);
 p.yz*=rot(-1.25+.14*sin(T*.11)+M.y*.14);
 p.xz*=rot(.35*sin(T*.07)+M.x*.25);
 float a=atan(p.z,p.x);
 float rad=1.14+.1*sin(2.*a+.6+T*.11);
 vec2 q=vec2(length(p.xz)-rad,p.y-.12*sin(a+T*.09));
 // one full turn of twist around the loop, drifting slowly, so the band folds over itself
 q*=rot(a+.9+T*.16);
 vec2 d=abs(q)-vec2(.3+.05*sin(a*3.-T*.13),.03);
 return (length(max(d,0.))+min(max(d.x,d.y),0.)-.13)*.55;
}
vec3 nrm(vec3 p){vec2 e=vec2(.0015,-.0015);
 return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
float shadow(vec3 p,vec3 L){float s=1.,t=.04;
 for(int i=0;i<18;i++){float h=map(p+L*t);s=min(s,9.*h/t);t+=clamp(h,.03,.25);if(s<.02||t>3.)break;}
 return clamp(s,0.,1.);}
float ao(vec3 p,vec3 n){float o=0.,w=1.;
 for(int i=1;i<=4;i++){float h=.07*float(i);o+=(h-map(p+n*h))*w;w*=.62;}
 return clamp(1.-2.4*o,0.,1.);}
float shade(vec3 p,vec3 rd){
 vec3 n=nrm(p),V=-rd,r=reflect(rd,n);
 vec3 L=normalize(vec3(-.55,.72,.62));
 float sh=shadow(p+n*.01,L);
 float oc=ao(p,n);
 float dif=max(dot(n,L),0.)*sh;
 float fill=max(dot(n,normalize(vec3(.7,-.2,.7))),0.);
 float fr=pow(1.-max(dot(n,V),0.),4.);
 // studio surroundings: dark floor, grey-white sky, one big soft box up-left and a strip light behind right
 float env=.04+.5*smoothstep(-.3,.85,r.y);
 env+=1.1*smoothstep(.72,.93,dot(r,normalize(vec3(-.6,.62,.5))));
 env+=.55*smoothstep(.8,.97,dot(r,normalize(vec3(.85,.15,-.5))));
 float spec=pow(max(dot(r,L),0.),60.)*sh;
 float rim=pow(1.-max(dot(n,V),0.),2.5)*smoothstep(-.1,.5,dot(n,normalize(vec3(.7,.25,-.65))));
 float c=(.01+.95*dif+.1*fill)*oc*oc;
 c=mix(c,env*mix(.45,1.,sh)*oc,.35+.55*fr);
 c+=1.6*spec+.5*rim*oc;
 c=1.-exp(-c*4.8);
 return mix(.03,.975,c);
}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*R)/S*.357;
 vec3 ro=vec3(0,0,4.2),rd=normalize(vec3(uv,-1.));
 float bg=.082+.03*(1.-smoothstep(0.,.6,length(uv)));
 float col=bg;
 // bounding sphere: background pixels skip the march
 float b=dot(ro,rd),cc=dot(ro,ro)-3.6,hd=b*b-cc;
 if(hd>0.){
  float t=max(0.,-b-sqrt(hd)),tf=-b+sqrt(hd),d=1.,dm=1e3,tm=t;
  float pix=.357/S*1.5;
  bool hit=false;
  for(int i=0;i<110;i++){d=map(ro+rd*t);if(d<dm){dm=d;tm=t;}if(d<.0004*t){hit=true;break;}t+=d;if(t>tf)break;}
  if(hit)col=shade(ro+rd*t,rd);
  else if(dm<pix*tm){
   // a near miss: an edge pixel, shaded at the closest approach and blended for a clean outline
   col=mix(shade(ro+rd*tm,rd),bg,clamp(dm/(pix*tm),0.,1.));
  }
 }
 gl_FragColor=vec4(col,col,col,1);
}`;

/** Dual-filter blur: one down step (to half size) or one up step (to double size) of the pyramid. */
const DOWN = `precision highp float;varying vec2 v;uniform sampler2D src;uniform vec2 h;
void main(){
 vec4 c=texture2D(src,v)*4.;
 c+=texture2D(src,v-h)+texture2D(src,v+h)+texture2D(src,v+vec2(h.x,-h.y))+texture2D(src,v-vec2(h.x,-h.y));
 gl_FragColor=c/8.;}`;
const UP = `precision highp float;varying vec2 v;uniform sampler2D src;uniform vec2 h;
void main(){
 vec4 c=texture2D(src,v+vec2(-h.x*2.,0.))+texture2D(src,v+vec2(h.x*2.,0.))+texture2D(src,v+vec2(0.,h.y*2.))+texture2D(src,v-vec2(0.,h.y*2.));
 c+=(texture2D(src,v+h)+texture2D(src,v-h)+texture2D(src,v+vec2(h.x,-h.y))+texture2D(src,v-vec2(h.x,-h.y)))*2.;
 gl_FragColor=c/12.;}`;

const ADVECT = `precision highp float;varying vec2 v;
uniform sampler2D vel,src;uniform vec2 tx;uniform float dt,keep;
void main(){vec2 c=v-dt*texture2D(vel,v).xy*tx;gl_FragColor=keep*texture2D(src,c);}`;

const SPLAT = `precision highp float;varying vec2 v;
uniform sampler2D src;uniform vec2 pt;uniform vec3 val;uniform float rad,asp;
void main(){vec2 d=v-pt;d.x*=asp;float g=exp(-dot(d,d)/rad);gl_FragColor=texture2D(src,v)+vec4(val*g,0.);}`;

const DIV = `precision highp float;varying vec2 v;uniform sampler2D vel;uniform vec2 tx;
void main(){
 float l=texture2D(vel,v-vec2(tx.x,0)).x,r=texture2D(vel,v+vec2(tx.x,0)).x;
 float b=texture2D(vel,v-vec2(0,tx.y)).y,t=texture2D(vel,v+vec2(0,tx.y)).y;
 gl_FragColor=vec4(.5*(r-l+t-b),0,0,1);}`;

const JACOBI = `precision highp float;varying vec2 v;uniform sampler2D pr,dv;uniform vec2 tx;
void main(){
 float l=texture2D(pr,v-vec2(tx.x,0)).x,r=texture2D(pr,v+vec2(tx.x,0)).x;
 float b=texture2D(pr,v-vec2(0,tx.y)).x,t=texture2D(pr,v+vec2(0,tx.y)).x;
 gl_FragColor=vec4((l+r+b+t-texture2D(dv,v).x)*.25,0,0,1);}`;

const GRAD = `precision highp float;varying vec2 v;uniform sampler2D pr,vel;uniform vec2 tx;
void main(){
 float l=texture2D(pr,v-vec2(tx.x,0)).x,r=texture2D(pr,v+vec2(tx.x,0)).x;
 float b=texture2D(pr,v-vec2(0,tx.y)).x,t=texture2D(pr,v+vec2(0,tx.y)).x;
 gl_FragColor=vec4(texture2D(vel,v).xy-.5*vec2(r-l,t-b),0,1);}`;

const FINAL = `precision highp float;varying vec2 v;
uniform sampler2D sharp,soft,vel,dye;uniform vec2 tx,P;uniform float F,W,on,T,asp,spot;
float h2(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec2 u=on*texture2D(vel,v).xy*tx;
 float d=on*texture2D(dye,v).x;
 // no fluid: a soft spot that follows the pointer and fades when it rests
 vec2 o=(v-P)*vec2(asp,1.);
 d=max(d,(1.-on)*spot*exp(-dot(o,o)/.012));
 // uneven, churning edge so the focus arrives in splashes and droplets and melts back the same way
 vec2 q=v*vec2(asp,1.)*16.+u*20.;
 float k=n2(q+T*.6)*.55+n2(q*2.2-T*.9)*.3+n2(q*4.7+T*1.3)*.15;
 float m=smoothstep(.4,.46,d+(k-.5)*1.25*min(1.,d*2.));
 vec2 lens=vec2(n2(q*1.1+T*.4),n2(q*1.1-T*.4+7.))-.5;
 vec2 bend=(u*W+lens*.035*min(1.,d*1.5))*m;
 float c=mix(texture2D(soft,v).r,texture2D(sharp,v-bend).r,m);
 gl_FragColor=vec4(vec3(mix(.082,c,F)),1);
}`;

/** Pixel budget for the sharp render (CSS pixels, device pixel ratio ignored): it is the costly pass. */
const BUDGET = 900_000;
/** Phones and tablets: their GPUs pay more per pixel. */
const BUDGET_TOUCH = 520_000;
/** Fluid grid, short side. */
const SIM = 128;
/** Pyramid depth below half size: more levels, wider blur. */
const LEVELS = 3;

export interface Liquid {
  destroy(): void;
}

type Target = { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number };

/** Returns null when WebGL or the band shader is unavailable, so the caller shows the still image. */
export function startLiquid(canvas: HTMLCanvasElement, grain: HTMLCanvasElement, onLost: () => void): Liquid | null {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const programs: WebGLProgram[] = [];
  const release = () => programs.forEach((pr) => gl.deleteProgram(pr));
  const program = (fs: string) => {
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const pr = gl.createProgram()!;
    const vs = mk(gl.VERTEX_SHADER, VS);
    const ps = mk(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(pr, vs);
    gl.attachShader(pr, ps);
    gl.bindAttribLocation(pr, 0, "p");
    gl.linkProgram(pr);
    // the program keeps what it needs; the shader objects can go now
    gl.deleteShader(vs);
    gl.deleteShader(ps);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.deleteProgram(pr);
      return null;
    }
    programs.push(pr);
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      pr,
      u: (n: string) => {
        if (!cache.has(n)) cache.set(n, gl.getUniformLocation(pr, n));
        return cache.get(n)!;
      },
    };
  };
  const band = program(BAND);
  const fin = program(FINAL);
  const down = program(DOWN);
  const up = program(UP);
  if (!band || !fin || !down || !up) {
    release();
    return null;
  }
  const advect = program(ADVECT);
  const splat = program(SPLAT);
  const div = program(DIV);
  const jacobi = program(JACOBI);
  const grad = program(GRAD);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const half = gl.getExtension("OES_texture_half_float");
  // some browsers only render into half float once this is asked for
  gl.getExtension("EXT_color_buffer_half_float");
  const halfLinear = gl.getExtension("OES_texture_half_float_linear");
  const make = (w: number, h: number, type: number, filter: number): Target | null => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, type, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fb);
      return null;
    }
    gl.clearColor(0, 0, 0, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, w, h };
  };
  const free = (t: Target | null) => {
    if (!t) return;
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fb);
  };

  // the blur levels hold smooth gradients: half float where it renders, so they do not band
  const blurType = half && halfLinear && make(4, 4, half.HALF_FLOAT_OES, gl.LINEAR);
  const smoothType = blurType && half ? half.HALF_FLOAT_OES : gl.UNSIGNED_BYTE;
  if (blurType) free(blurType);

  let sharpT: Target | null = null;
  let pyramid: Target[] = [];
  let fluid: { vel: [Target, Target]; dye: [Target, Target]; prs: [Target, Target]; dv: Target } | null = null;
  // render scale: within the pixel budget, and lowered if the device cannot keep up
  let quality = 1;
  let formPx = 1;
  const gx = grain.getContext("2d");
  const freeAll = () => {
    free(sharpT);
    pyramid.forEach(free);
    if (fluid) [...fluid.vel, ...fluid.dye, ...fluid.prs, fluid.dv].forEach(free);
    sharpT = null;
    pyramid = [];
    fluid = null;
  };
  let broken = false;
  const budget = window.matchMedia("(pointer: coarse)").matches ? BUDGET_TOUCH : BUDGET;
  const size = () => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const scale = Math.min(1, Math.sqrt(budget / (W * H))) * quality;
    const cw = Math.max(32, Math.round(W * scale));
    const ch = Math.max(32, Math.round(H * scale));
    // the band's on-screen half size: about a third of a wide screen, most of a tall one, with margin either way
    formPx = (W < H ? Math.min(0.4 * W, 0.27 * H) : Math.min(0.38 * W, 0.5 * H)) * scale;
    if (grain.width !== W || grain.height !== H) {
      grain.width = W;
      grain.height = H;
    }
    // same render size (a phone's address bar, say): keep the targets and the fluid as they are
    if (sharpT && cw === canvas.width && ch === canvas.height) return;
    canvas.width = cw;
    canvas.height = ch;
    freeAll();
    sharpT = make(canvas.width, canvas.height, gl.UNSIGNED_BYTE, gl.LINEAR);
    let w = canvas.width;
    let h = canvas.height;
    for (let i = 0; i <= LEVELS; i++) {
      w = Math.max(2, Math.round(w / 2));
      h = Math.max(2, Math.round(h / 2));
      const t = make(w, h, smoothType, gl.LINEAR);
      if (!t) break;
      pyramid.push(t);
    }
    broken = !sharpT || pyramid.length < LEVELS + 1;
    if (half && halfLinear && advect && splat && div && jacobi && grad) {
      const k = SIM / Math.min(canvas.width, canvas.height);
      const sw = Math.round(canvas.width * k);
      const shh = Math.round(canvas.height * k);
      const t = () => make(sw, shh, half.HALF_FLOAT_OES, gl.LINEAR);
      const all = [t(), t(), t(), t(), t(), t(), t()];
      if (all.every(Boolean)) {
        const [a, b, c, d, e, g, hh] = all as Target[];
        fluid = { vel: [a, b], dye: [c, d], prs: [e, g], dv: hh };
      } else all.forEach(free);
    }
  };
  size();
  let resized = false;
  const onResize = () => {
    resized = true;
  };
  window.addEventListener("resize", onResize);

  // a few pre-made noise tiles, drawn at random offsets every other frame
  const tiles: HTMLCanvasElement[] = [];
  try {
    for (let k = 0; k < 6; k++) {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const x = c.getContext("2d");
      if (!x) break; // no 2D canvas: the band still runs, just without grain
      const im = x.createImageData(256, 256);
      for (let i = 0; i < im.data.length; i += 4) {
        const val = Math.random() * 255;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = val;
        im.data[i + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      tiles.push(c);
    }
  } catch {
    tiles.length = 0; // out of memory for the tiles: run without grain
  }
  const patterns = gx ? tiles.map((c) => gx.createPattern(c, "repeat")).filter((x): x is CanvasPattern => !!x) : [];

  // pointer: smoothed tilt, the motion since the last frame for the fluid, and a spot strength for the no-fluid case
  let mx = 0;
  let my = 0;
  let sx = 0;
  let sy = 0;
  let px = -1;
  let py = -1;
  let dx = 0;
  let dy = 0;
  let spot = 0;
  // set when the pointer leaves or a finger lifts: the next contact starts a new stroke instead of a jump from here
  let fresh = false;
  const onMove = (e: PointerEvent) => {
    if (px >= 0 && !fresh) {
      dx += e.clientX - px;
      dy += e.clientY - py;
      spot = Math.min(1, spot + Math.hypot(e.clientX - px, e.clientY - py) / 120);
    }
    fresh = false;
    px = e.clientX;
    py = e.clientY;
    mx = px / window.innerWidth - 0.5;
    my = py / window.innerHeight - 0.5;
  };
  const onDown = (e: PointerEvent) => {
    fresh = false;
    px = e.clientX;
    py = e.clientY;
  };
  // the last position stays, so motion not yet drawn still lands and the no-fluid spot fades where it was
  const onOut = (e: PointerEvent) => {
    if (!e.relatedTarget) fresh = true;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerout", onOut, { passive: true });

  const draw = (p: { pr: WebGLProgram }, out: Target | null, w: number, h: number) => {
    gl.useProgram(p.pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    gl.viewport(0, 0, w, h);
  };
  const bind = (unit: number, t: Target) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    return unit;
  };
  const step = (dt: number, wall: number) => {
    if (!fluid) return;
    const F = fluid;
    const w = F.vel[0].w;
    const h = F.vel[0].h;
    const tx: [number, number] = [1 / w, 1 / h];
    // frame-rate independent fading: about a second and a quarter for a full reveal to melt back
    // (fades follow wall time, so a slow frame rate does not leave the reveal up longer)
    const fade = (perFrame: number) => Math.pow(perFrame, wall * 60);
    // pointer motion in, as a velocity splat plus dye where it passed
    if (px >= 0 && (dx || dy)) {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const pt: [number, number] = [px / W, 1 - py / H];
      const cap = (n: number) => Math.max(-60, Math.min(60, n));
      const fx = cap((dx / W) * w * 3.5);
      const fy = cap((-dy / H) * h * 3.5);
      const amt = Math.min(1, Math.hypot(dx, dy) / 50);
      for (const [pair, val] of [
        [F.vel, [fx, fy, 0]],
        [F.dye, [amt * 2.2, 0, 0]],
      ] as [[Target, Target], number[]][]) {
        draw(splat!, pair[1], w, h);
        gl.uniform1i(splat!.u("src"), bind(0, pair[0]));
        gl.uniform2f(splat!.u("pt"), pt[0], pt[1]);
        gl.uniform3f(splat!.u("val"), val[0], val[1], val[2]);
        gl.uniform1f(splat!.u("rad"), 0.0062);
        gl.uniform1f(splat!.u("asp"), w / h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        pair.reverse();
      }
      // a quick stroke throws a few droplets off to the sides
      if (amt > 0.3) {
        const n = Math.hypot(dx, dy) || 1;
        for (let i = 0; i < 6; i++) {
          const side = (Math.random() - 0.5) * 0.09;
          const back = Math.random() * 0.04;
          const q: [number, number] = [pt[0] + (-dy / n) * side - (dx / n) * back * 0.6, pt[1] - (dx / n) * side * (w / h) + (dy / n) * back * 0.6];
          draw(splat!, F.dye[1], w, h);
          gl.uniform1i(splat!.u("src"), bind(0, F.dye[0]));
          gl.uniform2f(splat!.u("pt"), q[0], q[1]);
          gl.uniform3f(splat!.u("val"), amt * (0.7 + Math.random() * 0.8), 0, 0);
          gl.uniform1f(splat!.u("rad"), 0.0004 + Math.random() * 0.001);
          gl.uniform1f(splat!.u("asp"), w / h);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          F.dye.reverse();
        }
      }
      dx = 0;
      dy = 0;
    }
    // advect velocity by itself
    draw(advect!, F.vel[1], w, h);
    gl.uniform1i(advect!.u("vel"), bind(0, F.vel[0]));
    gl.uniform1i(advect!.u("src"), bind(1, F.vel[0]));
    gl.uniform2f(advect!.u("tx"), tx[0], tx[1]);
    gl.uniform1f(advect!.u("dt"), dt);
    gl.uniform1f(advect!.u("keep"), fade(0.95));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    F.vel.reverse();
    // project: divergence, pressure, subtract the gradient
    draw(div!, F.dv, w, h);
    gl.uniform1i(div!.u("vel"), bind(0, F.vel[0]));
    gl.uniform2f(div!.u("tx"), tx[0], tx[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (let i = 0; i < 14; i++) {
      draw(jacobi!, F.prs[1], w, h);
      gl.uniform1i(jacobi!.u("pr"), bind(0, F.prs[0]));
      gl.uniform1i(jacobi!.u("dv"), bind(1, F.dv));
      gl.uniform2f(jacobi!.u("tx"), tx[0], tx[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      F.prs.reverse();
    }
    draw(grad!, F.vel[1], w, h);
    gl.uniform1i(grad!.u("pr"), bind(0, F.prs[0]));
    gl.uniform1i(grad!.u("vel"), bind(1, F.vel[0]));
    gl.uniform2f(grad!.u("tx"), tx[0], tx[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    F.vel.reverse();
    // dye follows the flow and fades
    draw(advect!, F.dye[1], w, h);
    gl.uniform1i(advect!.u("vel"), bind(0, F.vel[0]));
    gl.uniform1i(advect!.u("src"), bind(1, F.dye[0]));
    gl.uniform2f(advect!.u("tx"), tx[0], tx[1]);
    gl.uniform1f(advect!.u("dt"), dt);
    gl.uniform1f(advect!.u("keep"), fade(0.965));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    F.dye.reverse();
  };

  const t0 = performance.now();
  let last = t0;
  let f = 0;
  let raf = 0;
  let winT = 0;
  let winN = 0;
  let seen = 0;
  let crawl = 0;
  const loop = (now: number) => {
    const t = (now - t0) / 1000;
    const raw = (now - last) / 1000;
    // advection is semi-Lagrangian, so it stays stable with a long step; the cap only bounds a stall
    const dt = Math.min(1 / 15, raw);
    // easing and fading use the real elapsed time (bounded); only the fluid's advection step is capped
    const wall = Math.min(raw, 0.25);
    last = now;
    const ease = 1 - Math.pow(1 - 0.035, wall * 60);
    sx += (mx - sx) * ease;
    sy += (my - sy) * ease;
    spot *= Math.pow(0.95, wall * 60);
    // measured in windows of a second and a half: a device under ~28 fps gets a smaller render, twice at most, and
    // the still image if even that is too slow (a 30 fps cap alone does not count)
    // (the first frames carry shader warm-up, so they are left out)
    if (++seen > 10) {
      winT += Math.min(raw, 1);
      winN++;
    }
    if (winT > 1.5) {
      const fps = winN / winT;
      winT = 0;
      winN = 0;
      if (fps < 28 && quality > 0.6) {
        quality *= 0.75;
        size();
      } else {
        // already at the smallest render: only a sustained crawl (about six seconds under 15 fps) gives up, so a
        // passing hitch while the page loads never costs the effect
        crawl = quality > 0.6 || fps >= 15 ? 0 : crawl + 1;
        if (crawl >= 4) {
          destroy();
          onLost();
          return;
        }
      }
    }
    if (resized) {
      resized = false;
      size();
    }
    if (broken || !sharpT) {
      // could not allocate the render targets: free everything and show the still image
      destroy();
      onLost();
      return;
    }
    draw(band, sharpT, sharpT.w, sharpT.h);
    gl.uniform2f(band.u("R"), sharpT.w, sharpT.h);
    gl.uniform1f(band.u("T"), t);
    gl.uniform1f(band.u("S"), formPx);
    gl.uniform2f(band.u("M"), sx, -sy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // out of focus: down the pyramid to a sixteenth or so, then back up to half size
    let src: Target = sharpT;
    for (let i = 0; i < pyramid.length; i++) {
      const out = pyramid[i];
      draw(down, out, out.w, out.h);
      gl.uniform1i(down.u("src"), bind(0, src));
      gl.uniform2f(down.u("h"), 1 / src.w, 1 / src.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      src = out;
    }
    for (let i = pyramid.length - 2; i >= 0; i--) {
      const out = pyramid[i];
      draw(up, out, out.w, out.h);
      gl.uniform1i(up.u("src"), bind(0, src));
      gl.uniform2f(up.u("h"), 0.5 / src.w, 0.5 / src.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      src = out;
    }
    step(dt, wall);
    draw(fin, null, canvas.width, canvas.height);
    gl.uniform1i(fin.u("sharp"), bind(0, sharpT));
    gl.uniform1i(fin.u("soft"), bind(1, pyramid[0]));
    if (fluid) {
      gl.uniform1i(fin.u("vel"), bind(2, fluid.vel[0]));
      gl.uniform1i(fin.u("dye"), bind(3, fluid.dye[0]));
      gl.uniform2f(fin.u("tx"), 1 / fluid.vel[0].w, 1 / fluid.vel[0].h);
    } else {
      gl.uniform1i(fin.u("vel"), 1);
      gl.uniform1i(fin.u("dye"), 1);
    }
    gl.uniform1f(fin.u("on"), fluid ? 1 : 0);
    gl.uniform1f(fin.u("W"), 0.06);
    gl.uniform1f(fin.u("T"), t % 600);
    gl.uniform1f(fin.u("asp"), canvas.width / canvas.height);
    gl.uniform2f(fin.u("P"), px < 0 ? -9 : px / window.innerWidth, 1 - py / window.innerHeight);
    gl.uniform1f(fin.u("spot"), spot);
    // the band fades up out of the dark over the first second and a half
    const k = Math.min(1, Math.max(0, (t - 0.1) / 1.5));
    gl.uniform1f(fin.u("F"), 1 - Math.pow(1 - k, 3));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (gx && patterns.length && (f++ & 1) === 0) {
      gx.fillStyle = patterns[(Math.random() * patterns.length) | 0];
      gx.save();
      gx.translate(-Math.random() * 256, -Math.random() * 256);
      gx.fillRect(0, 0, grain.width + 256, grain.height + 256);
      gx.restore();
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  let lost = false;
  // nothing to draw for a hidden tab
  const onVis = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !lost) {
      last = performance.now();
      winT = 0;
      winN = 0;
      raf = requestAnimationFrame(loop);
    }
  };
  document.addEventListener("visibilitychange", onVis);

  const destroy = () => {
    if (!lost) {
      freeAll();
      gl.deleteBuffer(quad);
      release();
    }
    sharpT = null;
    pyramid = [];
    fluid = null;
    cancelAnimationFrame(raf);
    canvas.removeEventListener("webglcontextlost", onCtxLost);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerout", onOut);
    if (!lost) gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  // GPU reset or too many contexts: stop and let the caller show the still image
  const onCtxLost = () => {
    lost = true;
    destroy();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", onCtxLost);

  return { destroy };
}
