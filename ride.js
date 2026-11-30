/* JTL evreni — Kapı 01: Blur.
   Scroll-driven: the camera spirals around a portal on a wind-blown night
   hill (a lit luna park on the horizon), dives in, and loops inside the
   Blur. spiral before landing on the album. Plain WebGL2, no deps.
   Falls back to the CSS scene (.ride--static) when WebGL2 is missing. */
(function () {
  "use strict";
  var ride = document.querySelector(".ride");
  if (!ride) return;
  var stage = ride.querySelector(".ride-stage");
  var canvas = ride.querySelector(".ride-canvas");
  var copyA = ride.querySelector(".rc-a");
  var copyB = ride.querySelector(".rc-b");
  var flash = ride.querySelector(".ride-flash");
  var burst = ride.querySelector(".ride-burst");

  /* ---------- scroll progress (also drives the CSS fallback) ---------- */
  var target = 0, prog = 0;
  function readScroll() {
    var r = ride.getBoundingClientRect();
    var span = r.height - window.innerHeight;
    target = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
  }
  function ss(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  // phases of the scroll: 0–.60 spiral orbit, .60–.70 dive, .70–.94 inside the loop, .94–1 land
  function setCopy(e) {
    ride.style.setProperty("--p", e.toFixed(3));
    if (copyA) copyA.style.opacity = (1 - ss(0.07, 0.2, e)).toFixed(3);
    if (copyB) copyB.style.opacity = (ss(0.74, 0.80, e) * (1 - ss(0.88, 0.93, e))).toFixed(3);
    if (flash) flash.style.opacity = ss(0.93, 0.995, e).toFixed(3);
    if (burst) burst.style.opacity = (Math.sin(Math.PI * ss(0.64, 0.74, e)) * 0.85).toFixed(3);
  }
  window.addEventListener("scroll", readScroll, { passive: true });
  window.addEventListener("resize", readScroll);
  readScroll();

  /* ---------- WebGL2 ---------- */
  var gl = null;
  try { gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" }); } catch (e) { gl = null; }
  var fellBack = false;
  function fallback() {
    if (fellBack) return; fellBack = true;
    ride.classList.remove("ride--live"); ride.classList.add("ride--static");
    (function loop() { prog += (target - prog) * 0.1; setCopy(prog); requestAnimationFrame(loop); })();
  }
  if (!gl) { fallback(); return; }
  try { initGL(); } catch (err) { if (window.console) console.warn("JTL ride:", err); fallback(); }

  function initGL() {

  var mobile = Math.min(window.innerWidth, window.innerHeight) < 700 || /Mobi|Android/i.test(navigator.userAgent);

  /* shared terrain height (keep JS and GLSL identical) */
  function H(x, z) {
    var hill = 3.2 * Math.exp(-(x * x + z * z) / 220);
    var roll = 0.9 * Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) + 0.45 * Math.sin(x * 0.23 + z * 0.17);
    var d = Math.sqrt(x * x + z * z);
    var far = Math.min(1, Math.max(0, (d - 45) / 80)); far = far * far * (3 - 2 * far);
    return hill + roll + far * 6.0 * (0.55 + 0.45 * Math.sin(x * 0.045 + 0.7));
  }
  var GLSL_H = [
    "float H(vec2 p){",
    "  float hill = 3.2*exp(-dot(p,p)/220.0);",
    "  float roll = 0.9*sin(p.x*0.11+1.3)*cos(p.y*0.09) + 0.45*sin(p.x*0.23+p.y*0.17);",
    "  float far = smoothstep(45.0,125.0,length(p));",
    "  return hill + roll + far*6.0*(0.55+0.45*sin(p.x*0.045+0.7));",
    "}"].join("\n");

  var FOG = [
    "uniform vec3 uFog; uniform vec3 uCam;",
    "vec3 fogit(vec3 c, vec3 wp){ float d = length(wp-uCam); float f = 1.0-exp(-pow(d*0.0105,1.35)); return mix(c,uFog,clamp(f,0.0,1.0)); }"].join("\n");

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + "\n" + src);
    return s;
  }
  function prog_(vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, "#version 300 es\nprecision highp float;\n" + vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;\n" + fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p: p, u: u };
  }
  function buf(data, target_) { var b = gl.createBuffer(); gl.bindBuffer(target_ || gl.ARRAY_BUFFER, b); gl.bufferData(target_ || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  function attr(loc, b, size, stride, off, div) {
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride || 0, off || 0);
    if (div) gl.vertexAttribDivisor(loc, div);
  }

  /* ---------- math ---------- */
  function persp(fovy, asp, n, f) {
    var t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]);
  }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function lookAt(e, c, up) {
    var z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x);
    return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]), x: x, y: y, f: [-z[0], -z[1], -z[2]] };
  }
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
      var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s;
    }
    return o;
  }
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  /* ---------- scene constants ---------- */
  var PZ = 0, PBASE = H(0, 0) - 0.35;               // portal on the hilltop
  var PW = 1.55, PLEG = 3.3, PT = 0.42, PD = 0.75;  // inner half-width, leg height, frame thickness, depth
  var PCEN = [0, PBASE + PLEG * 0.82, PZ];
  var KLEIN = [0.0, 0.184, 0.655];

  /* ---------- programs ---------- */
  var SKY = prog_(
    "out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p*2.0-1.0; gl_Position = vec4(vUv,0.0,1.0); }",
    [
      "in vec2 vUv; out vec4 o;",
      "uniform vec3 uR,uU,uF; uniform vec2 uTan; uniform float uTime; uniform vec3 uFog;",
      "float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
      "float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }",
      "float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }",
      "void main(){",
      "  vec3 d = normalize(uF + vUv.x*uTan.x*uR + vUv.y*uTan.y*uU);",
      "  float y = d.y;",
      "  vec3 zen = vec3(0.006,0.010,0.045);",
      "  vec3 col = mix(uFog, zen, smoothstep(-0.02, 0.55, y));",
      "  // glow behind the portal and the luna park",
      "  float g = max(dot(d, normalize(vec3(0.0,0.05,-1.0))),0.0);",
      "  col += vec3(0.05,0.12,0.45)*pow(g,8.0)*0.9;",
      "  float lp = max(dot(d, normalize(vec3(0.30,0.10,-1.0))),0.0);",
      "  col += vec3(0.45,0.10,0.12)*pow(lp,60.0)*0.35;",
      "  // stars",
      "  vec2 sp = vec2(atan(d.z,d.x), asin(clamp(y,-1.0,1.0)))*vec2(160.0,160.0);",
      "  vec2 ci = floor(sp); float hs = h21(ci);",
      "  vec2 so = vec2(h21(ci+3.1), h21(ci+7.7))-0.5;",
      "  float st = smoothstep(0.16, 0.0, length(fract(sp)-0.5-so*0.6)) * step(0.982, hs);",
      "  st *= 0.55+0.45*sin(uTime*(1.5+hs*3.0)+hs*40.0);",
      "  col += vec3(0.85,0.88,1.0)*st*smoothstep(0.02,0.25,y)*1.2;",
      "  // moon",
      "  vec3 md = normalize(vec3(-0.55,0.42,-1.0)); float mm = dot(d,md);",
      "  col += vec3(0.92,0.92,0.88)*smoothstep(0.99955,0.9997,mm) + vec3(0.25,0.35,0.8)*pow(max(mm,0.0),400.0)*0.6;",
      "  // drifting clouds",
      "  vec2 cp = d.xz/(y+0.12)*0.9 + vec2(uTime*0.006,0.0);",
      "  float c = smoothstep(0.52,0.85,fbm(cp*0.8));",
      "  col = mix(col, vec3(0.10,0.16,0.42), c*0.55*smoothstep(0.0,0.22,y));",
      "  col += vec3(0.25,0.32,0.7)*c*0.12*pow(max(mm,0.0),6.0);",
      "  o = vec4(col,1.0);",
      "}"].join("\n"));

  var LIT = prog_(
    [
      "layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC;",
      "uniform mat4 uVP; out vec3 vW; out vec3 vN; out vec3 vC;",
      "void main(){ vW=aP; vN=aN; vC=aC; gl_Position = uVP*vec4(aP,1.0); }"].join("\n"),
    [
      "in vec3 vW; in vec3 vN; in vec3 vC; out vec4 o;",
      "uniform vec3 uPortal; uniform float uTime; uniform float uSpec;", FOG,
      "void main(){",
      "  vec3 n = normalize(vN);",
      "  vec3 md = normalize(vec3(-0.55,0.42,-1.0));",
      "  vec3 col = vC*(0.10 + 0.55*max(dot(n,md),0.0)*vec3(0.55,0.65,1.0));",
      "  vec3 L = uPortal - vW; float dl = length(L); L/=dl;",
      "  vec3 pc = vec3(0.55,0.62,1.0) + 0.25*vec3(sin(uTime*0.7),sin(uTime*0.7+2.0),sin(uTime*0.7+4.0));",
      "  float att = 6.0/(1.0+dl*dl*0.10);",
      "  col += vC*pc*max(dot(n,L),0.0)*att;",
      "  vec3 V = normalize(uCam-vW);",
      "  col += pc*pow(max(dot(reflect(-L,n),V),0.0),36.0)*att*uSpec;",
      "  o = vec4(fogit(col,vW),1.0);",
      "}"].join("\n"));

  var GRASS = prog_(
    [
      "layout(location=0) in vec2 aB; layout(location=1) in vec4 aI;",
      "uniform mat4 uVP; uniform float uTime; out vec3 vW; out float vT; out float vR;",
      GLSL_H,
      "void main(){",
      "  vec2 base = aI.xy; float hgt = aI.z; float r = aI.w; float t = aB.y;",
      "  float a = r*6.2831; vec2 side = vec2(cos(a), sin(a));",
      "  float w = sin(uTime*1.25 + base.x*0.32 + base.y*0.21)*0.55 + sin(uTime*2.3 + base.x*0.8 + r*9.0)*0.22 + 0.45;",
      "  float bend = w*t*t*0.6*hgt;",
      "  vec3 p; p.xz = base + side*aB.x*(0.085+0.04*r);",
      "  p.xz += normalize(vec2(1.0,0.45))*bend;",
      "  p.y = H(base) - 0.05 + t*hgt - bend*0.3*t;",
      "  vW = p; vT = t; vR = r;",
      "  gl_Position = uVP*vec4(p,1.0);",
      "}"].join("\n"),
    [
      "in vec3 vW; in float vT; in float vR; out vec4 o;",
      "uniform vec3 uPortal; uniform float uTime;", FOG,
      "void main(){",
      "  vec3 base = vec3(0.012,0.02,0.07);",
      "  vec3 tip = mix(vec3(0.16,0.22,0.52), vec3(0.30,0.34,0.62), vR);",
      "  vec3 col = mix(base, tip, pow(vT,1.4));",
      "  float dl = length(uPortal-vW);",
      "  vec3 pc = vec3(0.55,0.62,1.0) + 0.3*vec3(sin(uTime*0.7+vR*3.0),sin(uTime*0.7+2.0),sin(uTime*0.7+4.0+vR*2.0));",
      "  col += pc*min(3.2/(1.0+dl*dl*0.10), 1.1)*(0.25+vT)*0.5;",
      "  o = vec4(fogit(col,vW),1.0);",
      "}"].join("\n"));

  var PORTAL = prog_(
    [
      "layout(location=0) in vec3 aP; uniform mat4 uVP; out vec2 vL; out vec3 vW;",
      "uniform vec3 uBase;",
      "void main(){ vW=aP; vL = aP.xy - uBase.xy; gl_Position = uVP*vec4(aP,1.0); }"].join("\n"),
    [
      "in vec2 vL; in vec3 vW; out vec4 o; uniform float uTime; uniform float uNear; uniform vec2 uDim;",
      "float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
      "void main(){",
      "  vec2 q = vec2(vL.x, vL.y - uDim.y*0.62);",
      "  float zoom = 1.0 + uNear*2.5;",
      "  q /= zoom;",
      "  float r = length(q); float a = atan(q.y,q.x);",
      "  float s = sin(a + log(r+0.04)*5.5 - uTime*1.3);",
      "  float arms = smoothstep(0.15,0.75,s);",
      "  vec3 klein = vec3(0.0,0.184,0.655), pearl = vec3(0.93,0.92,0.89);",
      "  vec3 col = mix(klein*0.9, pearl, arms);",
      "  float n = h21(floor(gl_FragCoord.xy/1.5) + floor(uTime*20.0)*vec2(17.0,31.0));",
      "  vec3 irid = 0.55+0.45*cos(6.2831*(n*0.7 + r*0.15 + uTime*0.08 + vec3(0.0,0.33,0.67)));",
      "  col = mix(col, irid*1.15, 0.38*smoothstep(0.35,1.0,n));",
      "  float ex = abs(vL.x)/uDim.x; float ey = vL.y < uDim.y-uDim.x ? 0.0 : length(vec2(vL.x, vL.y-(uDim.y-uDim.x)))/uDim.x;",
      "  float edge = max(ex, ey);",
      "  col += vec3(0.85,0.88,1.0)*pow(edge,10.0)*0.8;",
      "  col *= 1.15 + 0.12*sin(uTime*2.0);",
      "  o = vec4(col,1.0);",
      "}"].join("\n"));

  var GLOW = prog_(
    [
      "layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec3 uC; uniform vec3 uR; uniform vec3 uU; uniform float uS; out vec2 vQ;",
      "void main(){ vQ=aQ; vec3 p = uC + (uR*aQ.x + uU*aQ.y)*uS; gl_Position = uVP*vec4(p,1.0); }"].join("\n"),
    [
      "in vec2 vQ; out vec4 o; uniform float uTime; uniform float uA;",
      "void main(){ float r = length(vQ); float g = exp(-r*r*5.0)*0.55 + exp(-r*r*28.0)*0.5;",
      "  vec3 c = vec3(0.45,0.55,1.0) + 0.25*vec3(sin(uTime*0.7),sin(uTime*0.7+2.0),sin(uTime*0.7+4.0));",
      "  o = vec4(c*g*uA, 1.0); }"].join("\n"));

  var PTS = prog_(
    [
      "layout(location=0) in vec3 aP; layout(location=1) in vec4 aC;",
      "uniform mat4 uVP; uniform float uPx; uniform vec3 uCam; out vec4 vC;",
      "void main(){ vC=aC; vec4 c = uVP*vec4(aP,1.0); gl_Position = c; float d = length(aP-uCam);",
      "  gl_PointSize = clamp(aC.a*uPx*120.0/max(d,1.0), 2.0, 44.0); }"].join("\n"),
    [
      "in vec4 vC; out vec4 o; uniform float uLine;",
      "void main(){ if(uLine>0.5){ o = vec4(vC.rgb*0.55,1.0); return; }",
      "  vec2 p = gl_PointCoord*2.0-1.0; float r = dot(p,p); if(r>1.0) discard;",
      "  float g = exp(-r*3.5); o = vec4(vC.rgb*g,1.0); }"].join("\n"));

  var INSIDE = prog_(
    "out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p*2.0-1.0; gl_Position = vec4(vUv,0.0,1.0); }",
    [
      "in vec2 vUv; out vec4 o; uniform float uTime; uniform float uDepth; uniform float uA; uniform vec2 uRes;",
      "float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
      "void main(){",
      "  vec2 uv = vUv*vec2(uRes.x/uRes.y,1.0);",
      "  uv += 0.06*vec2(sin(uTime*0.6), cos(uTime*0.5));",
      "  float r = length(uv), a = atan(uv.y,uv.x);",
      "  float z = 0.55/max(r,0.001) + uDepth + uTime*0.35;           // travel down the loop",
      "  float tw = a/6.2832*2.0 + z*0.9 - uTime*0.15;                  // two arms, twisting",
      "  float arm = 0.5+0.5*sin(tw*6.2832);",
      "  float rings = 0.5+0.5*sin(z*6.2832*1.5);",
      "  vec3 klein = vec3(0.0,0.184,0.655), pearl = vec3(0.93,0.92,0.89), night = vec3(0.01,0.02,0.08);",
      "  vec3 col = mix(klein*0.75, pearl, smoothstep(0.55,0.9,arm));",
      "  col = mix(col, col*0.55, smoothstep(0.7,1.0,rings)*0.5);",
      "  float n = h21(floor(gl_FragCoord.xy/2.0) + floor(uTime*20.0)*vec2(17.0,31.0));",
      "  vec3 irid = 0.55+0.45*cos(6.2832*(n*0.7 + z*0.08 + uTime*0.06 + vec3(0.0,0.33,0.67)));",
      "  col = mix(col, irid*1.1, 0.30*smoothstep(0.4,1.0,n)*smoothstep(0.55,0.9,arm));",
      "  col = mix(night, col, smoothstep(0.02,0.35,r));                // depth falls into the dark core",
      "  col += pearl*0.9*exp(-r*r*60.0);                               // light at the end of the loop",
      "  col *= 0.75 + 0.35*smoothstep(1.4,0.2,r);",
      "  o = vec4(col*uA, uA);",
      "}"].join("\n"));

  /* ---------- geometry ---------- */
  // ground
  var ground = (function () {
    var N = mobile ? 110 : 170, X0 = -120, X1 = 120, Z0 = -170, Z1 = 90;
    var P = [], Nn = [], C = [], I = [];
    for (var j = 0; j <= N; j++) for (var i = 0; i <= N; i++) {
      var x = X0 + (X1 - X0) * i / N, z = Z0 + (Z1 - Z0) * j / N, y = H(x, z), e = 0.25;
      var nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e), n = norm([nx, 2 * e, nz]);
      P.push(x, y, z); Nn.push(n[0], n[1], n[2]);
      var v = 0.8 + 0.2 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
      C.push(0.02 * v, 0.035 * v, 0.11 * v);
    }
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
      var a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; I.push(a, c, b, b, c, d);
    }
    return mesh(P, Nn, C, I);
  })();

  function mesh(P, N, C, I) {
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    attr(0, buf(new Float32Array(P)), 3); attr(1, buf(new Float32Array(N)), 3); attr(2, buf(new Float32Array(C)), 3);
    var big = P.length / 3 > 65535;
    buf(big ? new Uint32Array(I) : new Uint16Array(I), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return { vao: vao, n: I.length, t: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
  }
  // box helper into arrays
  function box(G, cx, cy, cz, sx, sy, sz, col, ry) {
    var c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    var F = [[[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
             [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [-1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]]];
    F.forEach(function (f) {
      var n = f[0], u = f[1], v = f[2], base = G.P.length / 3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) {
        var lx = (n[0] + u[0] * k[0] + v[0] * k[1]) * sx / 2, ly = (n[1] + u[1] * k[0] + v[1] * k[1]) * sy / 2, lz = (n[2] + u[2] * k[0] + v[2] * k[1]) * sz / 2;
        G.P.push(cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c);
        G.N.push(n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c);
        G.C.push(col[0], col[1], col[2]);
      });
      G.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
  }
  // portal arch: inner & outer outlines (U shape), extruded
  function outline(halfW, leg, n) {
    var pts = [];
    pts.push([-halfW, 0]);
    for (var i = 0; i <= n; i++) { var a = Math.PI - Math.PI * i / n; pts.push([Math.cos(a) * halfW, leg + Math.sin(a) * halfW]); }
    pts.push([halfW, 0]);
    return pts;
  }
  var archG = { P: [], N: [], C: [], I: [] }, ARC = 36;
  (function () {
    var inn = outline(PW, PLEG, ARC), out = outline(PW + PT, PLEG, ARC), stone = [0.80, 0.80, 0.82], zf = PZ + PD / 2, zb = PZ - PD / 2;
    function quad(a, b, c, d, n, col) {
      var base = archG.P.length / 3;
      [a, b, c, d].forEach(function (p) { archG.P.push(p[0], p[1], p[2]); archG.N.push(n[0], n[1], n[2]); archG.C.push(col[0], col[1], col[2]); });
      archG.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    for (var i = 0; i < inn.length - 1; i++) {
      var a = inn[i], b = inn[i + 1], c = out[i], d = out[i + 1], y0 = PBASE;
      // front & back faces
      quad([a[0], y0 + a[1], zf], [c[0], y0 + c[1], zf], [d[0], y0 + d[1], zf], [b[0], y0 + b[1], zf], [0, 0, 1], stone);
      quad([b[0], y0 + b[1], zb], [d[0], y0 + d[1], zb], [c[0], y0 + c[1], zb], [a[0], y0 + a[1], zb], [0, 0, -1], stone);
      // inner surface (normal toward the opening centre)
      var mi = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ni = norm([-mi[0], (PLEG - mi[1]) * (mi[1] > PLEG ? 1 : 0), 0]);
      quad([a[0], y0 + a[1], zb], [a[0], y0 + a[1], zf], [b[0], y0 + b[1], zf], [b[0], y0 + b[1], zb], ni, [0.9, 0.9, 0.95]);
      // outer surface
      var mo = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], no = norm([mo[0], (mo[1] - PLEG) * (mo[1] > PLEG ? 1 : 0), 0]);
      quad([c[0], y0 + c[1], zf], [c[0], y0 + c[1], zb], [d[0], y0 + d[1], zb], [d[0], y0 + d[1], zf], no, stone);
    }
    // little plinth
    box(archG, -PW - PT / 2, PBASE - 0.15, PZ, PT + 0.25, 0.5, PD + 0.25, [0.6, 0.6, 0.64], 0);
    box(archG, PW + PT / 2, PBASE - 0.15, PZ, PT + 0.25, 0.5, PD + 0.25, [0.6, 0.6, 0.64], 0);
  })();
  var arch = mesh(archG.P, archG.N, archG.C, archG.I);

  // portal surface (fan inside the inner outline), two sides
  var portal = (function () {
    var inn = outline(PW, PLEG, ARC), P = [0, PBASE + PLEG * 0.6, PZ], I = [];
    inn.forEach(function (p) { P.push(p[0], PBASE + p[1], PZ); });
    for (var i = 1; i < inn.length; i++) I.push(0, i, i + 1 > inn.length ? 1 : i + 1);
    I.push(0, inn.length, 1);
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    attr(0, buf(new Float32Array(P)), 3); buf(new Uint16Array(I), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return { vao: vao, n: I.length };
  })();

  // grass blades
  var grass = (function () {
    var SEG = 4, B = [];
    for (var i = 0; i < SEG; i++) { var t = i / SEG, w = Math.pow(1 - t, 0.8); B.push(-w, t, w, t); }
    B.push(0, 1);
    var COUNT = mobile ? 30000 : 100000, I = new Float32Array(COUNT * 4), k = 0;
    while (k < COUNT) {
      var x, z;
      var ra = rnd() * 6.2832, rr = rnd() < 0.6 ? Math.sqrt(rnd()) * (mobile ? 22 : 30) : 22 + rnd() * 40;
      x = Math.cos(ra) * rr; z = Math.sin(ra) * rr;                                    // a disc of field around the gate
      if (Math.abs(x) < PW + PT + 0.2 && Math.abs(z - PZ) < 0.7) continue;            // not through the arch
      var near = Math.exp(-(x * x + z * z) / 300);
      I[k * 4] = x; I[k * 4 + 1] = z; I[k * 4 + 2] = 0.45 + rnd() * 0.6 + near * 0.5; I[k * 4 + 3] = rnd(); k++;
    }
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    attr(0, buf(new Float32Array(B)), 2); attr(1, buf(I), 4, 0, 0, 1);
    gl.bindVertexArray(null);
    return { vao: vao, verts: B.length / 2, count: COUNT };
  })();

  // glow quad
  var quadVao = (function () { var v = gl.createVertexArray(); gl.bindVertexArray(v); attr(0, buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), 2); gl.bindVertexArray(null); return v; })();

  // luna park (dynamic points + lines) and fireflies
  var WC = [36, 0, -128]; WC[1] = H(WC[0], WC[2]) + 19; var WR = 16;
  var dynVao = gl.createVertexArray(), dynP = gl.createBuffer(), dynC = gl.createBuffer();
  gl.bindVertexArray(dynVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, dynP); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, dynC); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  var FLY = mobile ? 90 : 220, flies = [];
  for (var f = 0; f < FLY; f++) { var fa = rnd() * 6.2832, fr = 1.5 + rnd() * 16; flies.push([Math.cos(fa) * fr, rnd() * 3.2 + 0.3, Math.sin(fa) * fr, rnd() * 6.28, rnd()]); }
  var lineV = [], lineC = [], ptV = [], ptC = [];
  function L(a, b, c) { lineV.push(a[0], a[1], a[2], b[0], b[1], b[2]); lineC.push(c[0], c[1], c[2], 1, c[0], c[1], c[2], 1); }
  function Pt(p, c, s) { ptV.push(p[0], p[1], p[2]); ptC.push(c[0], c[1], c[2], s); }
  var RED = [1.0, 0.25, 0.2], PEARL = [1.0, 0.95, 0.85], GOLD = [1.0, 0.72, 0.3], BLUE = [0.45, 0.6, 1.0];
  function buildDyn(t) {
    lineV.length = lineC.length = ptV.length = ptC.length = 0;
    var rot = t * 0.07, n = 48, i, a, p, q;
    // ferris wheel: rim, spokes, legs, cabins
    var gy = H(WC[0], WC[2]);
    for (i = 0; i < n; i++) {
      a = rot + i / n * 6.2832; var a2 = rot + (i + 1) / n * 6.2832;
      p = [WC[0] + Math.cos(a) * WR, WC[1] + Math.sin(a) * WR, WC[2]]; q = [WC[0] + Math.cos(a2) * WR, WC[1] + Math.sin(a2) * WR, WC[2]];
      L(p, q, [0.35, 0.3, 0.45]);
      Pt(p, (i % 3 === 0) ? RED : PEARL, 1.6 + 0.6 * Math.sin(t * 3 + i));
      if (i % 4 === 0) { L(WC, p, [0.22, 0.2, 0.3]); Pt([p[0], p[1] - 1.1, p[2]], i % 8 === 0 ? GOLD : RED, 3.6); }
    }
    L(WC, [WC[0] - 9, gy, WC[2] + 2], [0.25, 0.22, 0.3]); L(WC, [WC[0] + 9, gy, WC[2] + 2], [0.25, 0.22, 0.3]);
    Pt(WC, GOLD, 4.0);
    // horizon lights
    for (i = 0; i < 26; i++) { var hx = -60 + i * 4.8 + Math.sin(i) * 2, hz = -158 + Math.cos(i * 1.7) * 6; Pt([hx, H(hx, hz) + 0.8 + (i % 3) * 0.6, hz], i % 4 ? GOLD : RED, 1.5 + 0.5 * Math.sin(t * 2 + i)); }
    // fireflies near the portal
    for (i = 0; i < flies.length; i++) {
      var fl = flies[i], fx = fl[0] + Math.sin(t * 0.3 + fl[3]) * 1.5, fz = fl[2] + Math.cos(t * 0.25 + fl[3] * 2) * 1.5;
      var fy = H(fx, fz) + fl[1] + Math.sin(t * 0.8 + fl[3]) * 0.4;
      var tw = 0.5 + 0.5 * Math.sin(t * 2.2 + fl[3] * 5);
      Pt([fx, fy, fz], fl[4] < 0.6 ? BLUE : (fl[4] < 0.85 ? PEARL : [1.0, 0.55, 0.85]), 0.05 + 0.1 * tw);
    }
  }

  /* ---------- render loop ---------- */
  var W = 0, Hh = 0, dpr = 1, start = performance.now(), visible = false, running = false, mx = 0, my = 0, smx = 0, smy = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5) * (mobile ? 0.85 : 0.9);
    W = Math.max(1, Math.floor(stage.clientWidth * dpr)); Hh = Math.max(1, Math.floor(stage.clientHeight * dpr));
    if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; }
  }
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", function (e) { mx = e.clientX / window.innerWidth * 2 - 1; my = e.clientY / window.innerHeight * 2 - 1; }, { passive: true });

  function frame(now) {
    if (!visible) { running = false; return; }
    requestAnimationFrame(frame);
    var t = (now - start) / 1000;
    prog += (target - prog) * 0.075;
    smx += (mx - smx) * 0.04; smy += (my - smy) * 0.04;
    var e = prog;
    // spiral orbit: one loop around the gate, radius and height closing in
    var u = ss(0, 0.60, e), ue = u * (2 - u);
    var theta = (1 - ue) * 6.01 + Math.sin(t * 0.15) * 0.05 * (1 - u);   // one loop; starts with the luna park behind the gate
    var lin = Math.min(1, e / 0.6), away = Math.pow(1 - lin, 1.5);
    var rad = 3.5 + 38.5 * away;
    var dive = ss(0.60, 0.70, e);
    rad = rad * (1 - dive) + (-0.8) * dive;                       // straight through the gate
    var ox = Math.sin(theta) * rad, oz = PZ + Math.cos(theta) * rad;
    var ground_ = H(ox, oz);
    var orbitY = Math.max(ground_ + 1.4, PCEN[1] + 1.4 + 7.6 * Math.pow(1 - lin, 1.2) - smy * 0.4 * (1 - u));
    var cam = [ox + smx * 0.5 * (1 - u), orbitY * (1 - dive) + (PCEN[1] - 0.2) * dive, oz];
    var tgt = dive > 0 ? [0, PCEN[1] - 0.2 * dive, PZ - 6 * dive] : [0, PCEN[1] - 0.4, PZ];
    var camZ = rad;                                               // distance to the gate plane, for the portal zoom
    setCopy(e);
    var inside = ss(0.665, 0.705, e);

    resize();
    gl.viewport(0, 0, W, Hh);
    var asp = W / Hh, fov = (asp < 0.8 ? 68 : 52) * Math.PI / 180;
    var V = lookAt(cam, tgt, [0, 1, 0]);
    var VP = mul(persp(fov, asp, 0.08, 600), V.m);
    var fogC = [0.035, 0.09, 0.34];
    var near = ss(14, 0.5, Math.abs(camZ));

    if (inside < 0.999) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(SKY.p);
    gl.uniform3fv(SKY.u.uR, V.x); gl.uniform3fv(SKY.u.uU, V.y); gl.uniform3fv(SKY.u.uF, V.f);
    gl.uniform2f(SKY.u.uTan, Math.tan(fov / 2) * asp, Math.tan(fov / 2));
    gl.uniform1f(SKY.u.uTime, t); gl.uniform3fv(SKY.u.uFog, fogC);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);

    // luna park lines (behind everything, depth-tested)
    buildDyn(t);
    gl.useProgram(PTS.p);
    gl.uniformMatrix4fv(PTS.u.uVP, false, VP); gl.uniform1f(PTS.u.uPx, Hh / 900); gl.uniform3fv(PTS.u.uCam, cam);
    gl.bindVertexArray(dynVao);
    gl.uniform1f(PTS.u.uLine, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, dynP); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineV), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, dynC); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineC), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, lineV.length / 3);

    gl.useProgram(LIT.p);
    gl.uniformMatrix4fv(LIT.u.uVP, false, VP); gl.uniform3fv(LIT.u.uPortal, PCEN); gl.uniform1f(LIT.u.uTime, t);
    gl.uniform3fv(LIT.u.uFog, fogC); gl.uniform3fv(LIT.u.uCam, cam);
    gl.uniform1f(LIT.u.uSpec, 0.2);
    gl.bindVertexArray(ground.vao); gl.drawElements(gl.TRIANGLES, ground.n, ground.t, 0);
    gl.disable(gl.CULL_FACE);
    gl.uniform1f(LIT.u.uSpec, 0.35);
    gl.bindVertexArray(arch.vao); gl.drawElements(gl.TRIANGLES, arch.n, arch.t, 0);

    gl.useProgram(PORTAL.p);
    gl.uniformMatrix4fv(PORTAL.u.uVP, false, VP); gl.uniform1f(PORTAL.u.uTime, t);
    gl.uniform3f(PORTAL.u.uBase, 0, PBASE, PZ); gl.uniform2f(PORTAL.u.uDim, PW, PLEG + PW);
    gl.uniform1f(PORTAL.u.uNear, near);
    gl.bindVertexArray(portal.vao); gl.drawElements(gl.TRIANGLES, portal.n, gl.UNSIGNED_SHORT, 0);

    gl.useProgram(GRASS.p);
    gl.uniformMatrix4fv(GRASS.u.uVP, false, VP); gl.uniform1f(GRASS.u.uTime, t); gl.uniform3fv(GRASS.u.uPortal, PCEN);
    gl.uniform3fv(GRASS.u.uFog, fogC); gl.uniform3fv(GRASS.u.uCam, cam);
    gl.bindVertexArray(grass.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, grass.verts, grass.count);

    // additive light: glow, luna park bulbs, fireflies
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.useProgram(PTS.p); gl.uniform1f(PTS.u.uLine, 0);
    gl.bindVertexArray(dynVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, dynP); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ptV), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, dynC); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ptC), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, ptV.length / 3);

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(GLOW.p);
    gl.uniformMatrix4fv(GLOW.u.uVP, false, VP); gl.uniform3fv(GLOW.u.uC, [PCEN[0], PCEN[1], PCEN[2] + 0.4]);
    gl.uniform3fv(GLOW.u.uR, V.x); gl.uniform3fv(GLOW.u.uU, V.y); gl.uniform1f(GLOW.u.uS, 7.5);
    gl.uniform1f(GLOW.u.uTime, t); gl.uniform1f(GLOW.u.uA, 0.55 * (1 - near * 0.6));
    gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true); gl.disable(gl.BLEND);
    }

    // inside the spiral: an endless loop the scroll travels through
    if (inside > 0.001) {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(INSIDE.p);
      gl.uniform1f(INSIDE.u.uTime, t); gl.uniform1f(INSIDE.u.uA, inside);
      gl.uniform1f(INSIDE.u.uDepth, ss(0.66, 1.0, e) * 9.0); gl.uniform2f(INSIDE.u.uRes, W, Hh);
      gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);

    if (!ride.classList.contains("ride--live")) ride.classList.add("ride--live");
  }

  new IntersectionObserver(function (es) {
    visible = es[0].isIntersecting;
    if (visible && !running) { running = true; readScroll(); requestAnimationFrame(frame); }
  }, { rootMargin: "200px 0px" }).observe(ride);

  canvas.addEventListener("webglcontextlost", function (ev) { ev.preventDefault(); visible = false; fallback(); });
  }
})();
