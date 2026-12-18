/**
 * Intro centrepiece: an uneven, saddle-warped silver ring, raymarched at low resolution, pushed around by a small
 * GPU fluid simulation that follows the pointer, and shown through a CSS blur for a soft-lens look. Film grain sits
 * on a second canvas. Plain WebGL1; the fluid needs half-float render targets and is skipped where they are missing.
 *
 * Fluid: velocity and dye live in half-float textures. Each frame the pointer's motion is splatted in, velocity is
 * advected, made divergence-free with a few Jacobi pressure iterations, and the dye is advected by it. The final pass
 * samples the ring image displaced along the velocity (the smear) and lifts it toward bright silver where dye is.
 */
const VS = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}";

const RING = `precision highp float;varying vec2 v;
uniform vec2 R;uniform float T,V;uniform vec2 M;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float map(vec3 p){
 p.yz*=rot(1.05+M.y*.16);
 p.xz*=rot(T*.025+M.x*.2);
 p.xy*=rot(.5);
 float a=atan(p.z,p.x);
 p.y-=.42*sin(a+T*.08)+.12*sin(a*3.-T*.12)*(1.+V*.6);
 float rad=1.05+.10*sin(a*2.+T*.06);
 float th=.36+.11*sin(a+1.7)+.04*sin(a*4.+T*.15);
 vec2 q=vec2(length(p.xz)-rad,p.y);
 return (length(q)-th)*.55;
}
vec3 nrm(vec3 p){vec2 e=vec2(.002,0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
void main(){
 vec2 uv=(v-.5)*R/min(R.x,R.y)*(R.x<R.y?1.6:1.);
 vec3 ro=vec3(0,0,4.15),rd=normalize(vec3(uv,-1.35));
 float t=0.,d;bool hit=false;
 for(int i=0;i<90;i++){d=map(ro+rd*t);if(d<.001){hit=true;break;}t+=d;if(t>10.)break;}
 float col=.085+.035*(1.-length(uv)*.8);
 if(hit){
  vec3 p=ro+rd*t,n=nrm(p);
  vec3 L=normalize(vec3(-.4,.75,.55));
  float dif=clamp(dot(n,L)*.6+.4,0.,1.);
  float spec=pow(max(dot(reflect(rd,n),L),0.),6.);
  float fr=pow(1.-max(dot(-rd,n),0.),2.5);
  float occ=clamp(map(p+n*.25)/.25*.55+.45,0.,1.);
  col=clamp(dif*dif*.95*occ+spec*.35-fr*.55,0.,1.);
  col=mix(.06,.97,smoothstep(.02,.36,col));
 }
 gl_FragColor=vec4(col,col,col,1);
}`;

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

const BLUR = `precision highp float;varying vec2 v;uniform sampler2D src;uniform vec2 dir;
void main(){
 vec4 c=texture2D(src,v)*.1964;
 c+=(texture2D(src,v+dir*1.4118)+texture2D(src,v-dir*1.4118))*.2969;
 c+=(texture2D(src,v+dir*3.2941)+texture2D(src,v-dir*3.2941))*.0945;
 c+=(texture2D(src,v+dir*5.1765)+texture2D(src,v-dir*5.1765))*.0104;
 gl_FragColor=c;}`;

const FINAL = `precision highp float;varying vec2 v;
uniform sampler2D ring,vel,dye;uniform vec2 tx;uniform float F,W,on,T;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec2 u=texture2D(vel,v).xy*tx;
 float c=texture2D(ring,v-u*W*on).r;
 float d=on*texture2D(dye,v).x;
 // break the ink into uneven drops that churn as they fade: three octaves, so thin ink tears into holes and specks
 vec2 q=v*vec2(11.,7.)+u*10.;
 float k=n2(q+T*.6)*.62+n2(q*2.1-T*.8)*.38;
 k=smoothstep(.25,.75,k);
 d*=.2+1.6*k;
 // the ink inverts what it covers, with a short, crisp edge: dark drops on the silver, bright drops in the dark
 c=mix(c,.96-c*.9,smoothstep(.24,.36,d));
 float bg=.085;
 gl_FragColor=vec4(vec3(mix(bg,c,F)),1);
}`;

/** Internal resolution relative to CSS pixels: the CSS blur hides it and keeps the raymarch cheap. */
const SCALE = 0.3;
/** Fluid grid, short side. */
const SIM = 128;

export interface Liquid {
  destroy(): void;
}

type Target = { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number };

/** Returns null when WebGL or the ring shader is unavailable, so the caller shows the still image. */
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
  const ring = program(RING);
  const fin = program(FINAL);
  const blur = program(BLUR);
  if (!ring || !fin || !blur) {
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

  let ringT: Target | null = null;
  let tmpT: Target | null = null;
  let fluid: { vel: [Target, Target]; dye: [Target, Target]; prs: [Target, Target]; dv: Target } | null = null;
  const gx = grain.getContext("2d");
  const size = () => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = Math.max(32, Math.round(W * 1.08 * SCALE));
    canvas.height = Math.max(32, Math.round(H * 1.08 * SCALE));
    grain.width = W;
    grain.height = H;
    free(ringT);
    free(tmpT);
    ringT = make(canvas.width, canvas.height, gl.UNSIGNED_BYTE, gl.LINEAR);
    tmpT = make(canvas.width, canvas.height, gl.UNSIGNED_BYTE, gl.LINEAR);
    if (fluid) [...fluid.vel, ...fluid.dye, ...fluid.prs, fluid.dv].forEach(free);
    fluid = null;
    if (half && advect && splat && div && jacobi && grad) {
      const k = SIM / Math.min(canvas.width, canvas.height);
      const sw = Math.round(canvas.width * k);
      const shh = Math.round(canvas.height * k);
      const f = halfLinear ? gl.LINEAR : gl.NEAREST;
      const t = () => make(sw, shh, half.HALF_FLOAT_OES, f);
      const all = [t(), t(), t(), t(), t(), t(), t()];
      if (all.every(Boolean)) {
        const [a, b, c, d, e, g, h] = all as Target[];
        fluid = { vel: [a, b], dye: [c, d], prs: [e, g], dv: h };
      } else all.forEach(free);
    }
  };
  size();
  window.addEventListener("resize", size);

  // a few pre-made noise tiles, drawn at random offsets every other frame
  const tiles: HTMLCanvasElement[] = [];
  try {
    for (let k = 0; k < 6; k++) {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const x = c.getContext("2d");
      if (!x) break; // no 2D canvas: the ring still runs, just without grain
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

  // pointer: smoothed tilt, a speed that stirs the ring, and the motion since the last frame for the fluid
  let mx = 0;
  let my = 0;
  let sx = 0;
  let sy = 0;
  let vel = 0;
  let px = -1;
  let py = -1;
  let dx = 0;
  let dy = 0;
  const onMove = (e: PointerEvent) => {
    if (px >= 0) {
      dx += e.clientX - px;
      dy += e.clientY - py;
      vel = Math.min(1, vel + Math.hypot(e.clientX - px, e.clientY - py) / 400);
    }
    px = e.clientX;
    py = e.clientY;
    mx = px / window.innerWidth - 0.5;
    my = py / window.innerHeight - 0.5;
  };
  window.addEventListener("pointermove", onMove, { passive: true });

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
  const step = (dt: number) => {
    if (!fluid) return;
    const F = fluid;
    const w = F.vel[0].w;
    const h = F.vel[0].h;
    const tx: [number, number] = [1 / w, 1 / h];
    // pointer motion in, as a velocity splat plus dye where it passed
    if (px >= 0 && (dx || dy)) {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const pt: [number, number] = [(px + 0.04 * W) / (1.08 * W), 1 - (py + 0.04 * H) / (1.08 * H)];
      const cap = (n: number) => Math.max(-60, Math.min(60, n));
      const fx = cap((dx / W) * w * 6);
      const fy = cap((-dy / H) * h * 6);
      const amt = Math.min(1, Math.hypot(dx, dy) / 60);
      for (const [pair, val] of [
        [F.vel, [fx, fy, 0]],
        [F.dye, [amt * 1.3, 0, 0]],
      ] as [[Target, Target], number[]][]) {
        draw(splat!, pair[1], w, h);
        gl.uniform1i(splat!.u("src"), bind(0, pair[0]));
        gl.uniform2f(splat!.u("pt"), pt[0], pt[1]);
        gl.uniform3f(splat!.u("val"), val[0], val[1], val[2]);
        gl.uniform1f(splat!.u("rad"), 0.006);
        gl.uniform1f(splat!.u("asp"), w / h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        pair.reverse();
      }
      // a fast stroke throws a few small droplets to the sides
      if (amt > 0.35) {
        const n = Math.hypot(dx, dy) || 1;
        for (let i = 0; i < 3; i++) {
          const side = (Math.random() - 0.5) * 0.06;
          const back = Math.random() * 0.03;
          const q: [number, number] = [pt[0] + (-dy / n) * side - (dx / n) * back * 0.6, pt[1] - (dx / n) * side * (w / h) + (dy / n) * back * 0.6];
          draw(splat!, F.dye[1], w, h);
          gl.uniform1i(splat!.u("src"), bind(0, F.dye[0]));
          gl.uniform2f(splat!.u("pt"), q[0], q[1]);
          gl.uniform3f(splat!.u("val"), amt * (0.6 + Math.random() * 0.8), 0, 0);
          gl.uniform1f(splat!.u("rad"), 0.0006 + Math.random() * 0.0012);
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
    gl.uniform1f(advect!.u("keep"), 0.97);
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
    gl.uniform1f(advect!.u("keep"), 0.958);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    F.dye.reverse();
  };

  const t0 = performance.now();
  let last = t0;
  let f = 0;
  let raf = 0;
  const loop = (now: number) => {
    const t = (now - t0) / 1000;
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    sx += (mx - sx) * 0.035;
    sy += (my - sy) * 0.035;
    vel *= 0.96;
    if (!ringT) {
      // could not allocate the render target: free everything and show the still image
      destroy();
      onLost();
      return;
    }
    draw(ring, ringT, ringT.w, ringT.h);
    gl.uniform2f(ring.u("R"), ringT.w, ringT.h);
    gl.uniform1f(ring.u("T"), t);
    gl.uniform2f(ring.u("M"), sx, -sy);
    gl.uniform1f(ring.u("V"), vel);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // the ring alone goes out of focus (two separable passes); the ink drawn later stays sharper
    if (tmpT) {
      const spread = Math.max(1, canvas.height / 115);
      draw(blur, tmpT, tmpT.w, tmpT.h);
      gl.uniform1i(blur.u("src"), bind(0, ringT));
      gl.uniform2f(blur.u("dir"), spread / ringT.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      draw(blur, ringT, ringT.w, ringT.h);
      gl.uniform1i(blur.u("src"), bind(0, tmpT));
      gl.uniform2f(blur.u("dir"), 0, spread / ringT.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    step(dt);
    draw(fin, null, canvas.width, canvas.height);
    gl.uniform1i(fin.u("ring"), bind(0, ringT));
    if (fluid) {
      gl.uniform1i(fin.u("vel"), bind(1, fluid.vel[0]));
      gl.uniform1i(fin.u("dye"), bind(2, fluid.dye[0]));
      gl.uniform2f(fin.u("tx"), 1 / fluid.vel[0].w, 1 / fluid.vel[0].h);
    } else {
      gl.uniform1i(fin.u("vel"), 0);
      gl.uniform1i(fin.u("dye"), 0);
    }
    gl.uniform1f(fin.u("on"), fluid ? 1 : 0);
    gl.uniform1f(fin.u("W"), 0.018);
    gl.uniform1f(fin.u("T"), t);
    // the ring fades up out of the dark over the first second and a half
    const k = Math.min(1, Math.max(0, (t - 0.1) / 1.5));
    gl.uniform1f(fin.u("F"), 1 - Math.pow(1 - k, 3));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (gx && tiles.length && (f++ & 1) === 0) {
      gx.fillStyle = gx.createPattern(tiles[(Math.random() * tiles.length) | 0], "repeat")!;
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
      raf = requestAnimationFrame(loop);
    }
  };
  document.addEventListener("visibilitychange", onVis);

  const destroy = () => {
    if (!lost) {
      free(ringT);
      free(tmpT);
      if (fluid) [...fluid.vel, ...fluid.dye, ...fluid.prs, fluid.dv].forEach(free);
      gl.deleteBuffer(quad);
      release();
    }
    ringT = tmpT = null;
    fluid = null;
    cancelAnimationFrame(raf);
    canvas.removeEventListener("webglcontextlost", onCtxLost);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("resize", size);
    window.removeEventListener("pointermove", onMove);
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
