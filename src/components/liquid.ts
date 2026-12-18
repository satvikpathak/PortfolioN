/**
 * Liquid-silver monogram: one full-screen triangle and a fragment shader. The mark is drawn once into a blurred
 * height map; the shader warps it with flowing noise and the pointer, then lights it like polished metal.
 */
const VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FS = `precision highp float;
uniform sampler2D m;uniform vec2 res,mo,vel;uniform float t,en;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*nz(p);p*=2.03;a*=.5;}return v;}
float M(vec2 uv){return texture2D(m,vec2(uv.x,1.-uv.y)).r;}
void main(){
 vec2 uv=gl_FragCoord.xy/res,asp=vec2(res.x/res.y,1.);
 vec2 d=(uv-mo)*asp;float f=exp(-dot(d,d)*9.);
 vec2 q=vec2(fbm(uv*2.2+t*.06),fbm(uv*2.2+7.3-t*.05))-.5;
 vec2 p=uv+q*.11-vel*f*1.1-d/asp*f*.12;
 p+=vec2(sin(p.y*9.+t*.8),cos(p.x*7.-t*.7))*.006;
 float h=M(p);
 vec2 e=vec2(7./res.x,0.),e2=vec2(0.,7./res.y);
 float gx=(M(p+e)-M(p-e))+.5*(M(p+2.*e)-M(p-2.*e)),gy=(M(p+e2)-M(p-e2))+.5*(M(p+2.*e2)-M(p-2.*e2));
 vec3 n=normalize(vec3(-gx*4.2,-gy*4.2,1.));
 vec3 rf=reflect(vec3(0.,0.,-1.),n);
 float sky=.5+.5*sin(3.4*(rf.y+.45*rf.x)+(fbm(p*1.6+t*.05)-.5)*2.2+1.2);
 float spec=pow(max(dot(n,normalize(vec3(-.45,.55,.7))),0.),18.);
 float lum=clamp(.06+.78*sky+.8*spec-.35*(1.-n.z)+.12*h,0.,1.);lum=smoothstep(.06,.92,lum);
 vec3 silver=mix(vec3(.07,.075,.08),vec3(.95,.955,.96),lum);
 float a=smoothstep(.03,.45,h);
 vec3 bg=vec3(.043)*(1.-.35*length((uv-.5)*asp));
 vec3 col=mix(bg,silver,a);
 col+=(h21(gl_FragCoord.xy+t)-.5)*.035;
 float rad=en*2.2;col=mix(vec3(.953,.949,.937),col,smoothstep(rad-.08,rad,length(d)));
 gl_FragColor=vec4(col,1.);}`;

export interface Liquid {
  /** Start the white flood from the pointer; resolves when the screen is covered. */
  flood(): Promise<void>;
  destroy(): void;
}

/** Returns null when WebGL is unavailable, so the caller can show the static fallback. */
export function startLiquid(canvas: HTMLCanvasElement, text: string, font: string, onLost: () => void): Liquid | null {
  const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(["m", "res", "mo", "vel", "t", "en"].map((k) => [k, gl.getUniformLocation(prog, k)]));
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const mask = document.createElement("canvas");
  const mc = mask.getContext("2d")!;
  let W = 0;
  let H = 0;
  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    mask.width = Math.round(W * 0.5);
    mask.height = Math.round(H * 0.5);
    mc.fillStyle = "#000";
    mc.fillRect(0, 0, mask.width, mask.height);
    const fs = Math.min(mask.width * 0.44, mask.height * 0.78);
    mc.font = `italic 900 ${fs}px ${font}`;
    mc.textAlign = "center";
    mc.textBaseline = "middle";
    const blur = fs * 0.06;
    mc.fillStyle = "#fff";
    mc.save();
    mc.translate(mask.width / 2, mask.height * 0.52);
    mc.scale(1, 1.08);
    if (typeof mc.filter === "string") {
      mc.filter = `blur(${blur}px)`;
      mc.fillText(text, 0, 0);
      mc.filter = "none";
    } else {
      // Safari before 18 has no ctx.filter: draw the text far off-canvas and keep only its blurred shadow.
      // shadowBlur is about twice the Gaussian sigma; three passes rebuild the solid core.
      const off = mask.width * 4;
      mc.shadowColor = "#fff";
      mc.shadowBlur = blur * 2;
      mc.shadowOffsetX = off;
      for (let i = 0; i < 3; i++) mc.fillText(text, -off, 0);
    }
    mc.restore();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask);
  };
  size();
  window.addEventListener("resize", size);

  let mx = W / 2;
  let my = H / 2;
  const onMove = (e: PointerEvent) => {
    mx = e.clientX;
    my = e.clientY;
  };
  window.addEventListener("pointermove", onMove, { passive: true });

  let sx = 0.5;
  let sy = 0.5;
  let vx = 0;
  let vy = 0;
  let enter = 0;
  let flooding: (() => void) | null = null;
  let raf = 0;
  const t0 = performance.now();
  const frame = (now: number) => {
    const nx = sx + (mx / W - sx) * 0.08;
    const ny = sy + (1 - my / H - sy) * 0.08;
    vx += ((nx - sx) * 6 - vx) * 0.15;
    vy += ((ny - sy) * 6 - vy) * 0.15;
    sx = nx;
    sy = ny;
    if (flooding) {
      enter = Math.min(1, enter + 0.022);
      if (enter >= 1) {
        const done = flooding;
        flooding = null;
        done();
      }
    }
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform2f(U.mo, sx, sy);
    gl.uniform2f(U.vel, vx, vy);
    gl.uniform1f(U.t, (now - t0) / 1000);
    gl.uniform1f(U.en, enter * enter);
    gl.uniform1i(U.m, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  let destroyed = false;
  let isLost = false;
  // GPU reset or too many contexts: stop drawing, finish any flood, and let the caller show the still mark.
  const lost = () => {
    cancelAnimationFrame(raf);
    isLost = true;
    if (destroyed) return;
    if (flooding) {
      const done = flooding;
      flooding = null;
      done();
    }
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);

  return {
    flood: () => new Promise<void>((resolve) => (isLost ? resolve() : (flooding = resolve))),
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", lost);
      window.removeEventListener("resize", size);
      window.removeEventListener("pointermove", onMove);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
