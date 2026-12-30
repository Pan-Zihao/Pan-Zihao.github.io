// The interactive scene: a cloud of noise passes through 16 layers of glass and is shaped into the distribution of images.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// similarity of each layer to a deep level (what the image is) and a shallow level (how it looks) of an encoder the models never saw
const SIM = [
  [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .05, .17, .22, .24, .17], [.05, .05, .05, .05, .05, .05, .05, .05, .06, .06, .06, .06, .14, .30, .40, .53, .34]],
  [[0, .01, .01, .01, .02, .03, .04, .06, .11, .18, .22, .21, .20, .16, .11, .09, .04], [.06, .08, .10, .13, .15, .16, .17, .19, .21, .24, .29, .39, .53, .65, .69, .65, .34]],
  [[0, .01, .01, .02, .03, .05, .10, .19, .33, .26, .23, .20, .18, .14, .11, .09, .04], [.06, .09, .12, .14, .16, .18, .19, .19, .16, .25, .37, .53, .60, .70, .70, .68, .34]]];
const top = a => a.map((_, i) => Math.max(...a.slice(0, i + 1)));
const NET = SIM.map(([s, d]) => ({ S: top(s).map(v => clamp(v / .335) ** .9), D: top(d).map((v, b) => b < 8 ? 0 : b === 16 ? 1 : ss(.2, .72, v)) }));
const at = (a, b) => { const i = clamp(Math.floor(b), 0, 15), f = clamp(b - i); return lerp(a[i], a[i + 1], f); };
export const shape = (m, b) => ({ s: Math.max(at(NET[m].S, clamp(b, 0, 16)), ss(15, 16.4, b)), d: Math.max(at(NET[m].D, clamp(b, 0, 15.99)), ss(15, 16.4, b)) });

const COL = ['#1F5FD6', '#E08A00', '#0B8F7C', '#7A3FC2', '#7F9E00'].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)), SLATE = [.30, .37, .48];
// a thin curved sheet: the low-dimensional surface that images live on
const MAN = (() => { const n = 400, L = 7.9, C = [[0, 0]], th = s => 1.16 * Math.cos(2 * Math.PI * s * .92 + .45); for (let i = 0; i < n; i++) { const a = th((i + .5) / n), [x, z] = C[i]; C.push([x + Math.cos(a) * L / n, z + Math.sin(a) * L / n]); } const mx = C[n][0] / 2, mz = C.reduce((a, c) => a + c[1], 0) / (n + 1);
  return (u, v) => { const q = u * n, i = clamp(Math.floor(q), 0, n - 1), f = q - i, x = lerp(C[i][0], C[i + 1][0], f) - mx, z = lerp(C[i][1], C[i + 1][1], f) - mz, y = (v - .5) * 4.85, w = .42 * Math.sin(3.4 * (u - .5)); return [x + .10 * y * Math.sin(3 * u), y * Math.cos(w) + .30 * Math.sin(4.6 * u + .2) - .12, -z + y * Math.sin(w) - .13 * y * y * Math.cos(5.2 * u - .4)]; }; })();
const N = 6500, cloud = (() => { const r = rng(17), g = () => Math.sqrt(-2 * Math.log(1 - r() * .99)) * Math.cos(r() * 6.283), warp = (u, v) => v + ss(0, .16, u) * (.05 * Math.sin(8.2 * u + 1) + .028 * Math.sin(19 * u + 2.1 + 5 * v));
  const C = [0, 1, 2, 3, 4].flatMap(k => [.15, .40, .64, .88].map(u => [u + (r() - .5) * .16, (k + .5) / 5 + (r() - .5) * .10, .045 + .055 * r(), .03 + .035 * r()])), a = [];
  for (let i = 0; i < N; i++) { const z = [g(), g(), g()]; let u, v; do { if (r() < .4) { u = r(); v = r(); } else { const c = C[r() * 20 | 0]; u = c[0] + g() * c[2]; v = c[1] + g() * c[3]; } } while (u < 0 || u > 1 || v < 0 || v > 1); const k = clamp(Math.floor((warp(u, v) + g() * .016) * 5), 0, 4), q = MAN(lerp(u, .5, .28), lerp(v, (k + .5) / 5, .5)).map((p, j) => p + z[j] * .30); a.push(...z, ...MAN(u, v), ...q, ...COL[4 - k], r()); }
  return new Float32Array(a); })();

const XA = -6.3, XB = 4, XN = -9.5, XM = 7.1, HS = 1.75, X = b => lerp(XA, XB, b / 16), YAW = .31;
const place = b => b < 1 ? lerp(XN, X(1), ss(0, 1, b)) : b > 16 ? lerp(X(16), XM, ss(16, 17, b)) : X(b);
const turn = ([x, y, z], w, p) => { const a = Math.cos(p), b = Math.sin(p), c = Math.cos(w), d = Math.sin(w), Y = a * y - b * z, Z = b * y + a * z; return [c * x + d * Z, Y, -d * x + c * Z]; };

const VS_P = `#version 300 es
layout(location=0) in vec3 z; layout(location=1) in vec3 m; layout(location=2) in vec3 q; layout(location=3) in vec4 c;
uniform mat4 V; uniform vec3 org; uniform float s,d,sc,yaw,pit,time,px,size,al; uniform vec3 slate; out vec4 col;
void main(){ vec3 k=z.zxy*40., n=z*1.12+.16*vec3(sin(time*.55+k.x),cos(time*.48+k.y),sin(time*.6+k.z)); n.y*=.86; float e=smoothstep(0.,1.,s), f=smoothstep(0.,1.,d);
 vec3 p=mix(mix(n,q,e),m,f); float a=cos(pit),b=sin(pit),g=cos(yaw),h=sin(yaw); p=vec3(p.x,a*p.y-b*p.z,b*p.y+a*p.z); p=vec3(g*p.x+h*p.z,p.y,-h*p.x+g*p.z);
 gl_Position=V*vec4(p*sc+org,1.); gl_PointSize=max(1.6*px,size*(.75+.5*c.w)/gl_Position.w); col=vec4(mix(slate,c.rgb,smoothstep(.08,.6,s)),al); }`,
FS_P = `#version 300 es
precision highp float; in vec4 col; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; float n=sqrt(1.-r), l=.80+.34*dot(vec3(p.x,-p.y,n),vec3(-.42,.62,.66)); float a=col.a*smoothstep(1.,.72,r); o=vec4(min(col.rgb*l+.10*pow(n,10.),1.)*a,a); }`,
VS_L = `#version 300 es
layout(location=0) in vec4 p; layout(location=1) in vec4 c; uniform mat4 V; uniform float px; out vec4 col; void main(){ gl_Position=V*vec4(p.xyz,1.); gl_PointSize=max(1.5*px,p.w/gl_Position.w); col=c; }`,
VS_G = `#version 300 es
layout(location=0) in vec2 a; uniform mat4 V; uniform vec3 org; uniform float h; out vec2 uv; void main(){ uv=a*h; gl_Position=V*vec4(org+vec3(0.,uv.y,uv.x),1.); }`,
FS_G = `#version 300 es
precision highp float; in vec2 uv; uniform float h,k,edge,dens; uniform vec3 tint,rim; out vec4 o;
void main(){ vec2 q=abs(uv)-(h-.30); float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.30, w=fwidth(d)*1.1; float inside=smoothstep(w,-w,d), e=inside*smoothstep(-.075-w,-.035,d), sh=.75+.5*smoothstep(-h,h,uv.y+.45*uv.x);
 float a=(dens*sh*inside+e*edge)*k; vec3 c=mix(tint,rim,clamp(e*edge/(a/k+1e-4),0.,1.)); o=vec4(c*a,a); }`;

const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k]; return o; };
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function scene(canvas, hud, pictures) {
  const g = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true, alpha: true }); if (!g) return null;
  const c = hud.getContext('2d'), prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.linkProgram(p); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
  const P = prog(VS_P, FS_P), L = prog(VS_L, FS_P), S = prog(VS_G, FS_G);
  const vao = (data, attrs, stride, use = g.STATIC_DRAW) => { const v = g.createVertexArray(), b = g.createBuffer(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, use); attrs.forEach(([n, o], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, stride, o * 4); }); return { v, b }; };
  const A = vao(cloud, [[3, 0], [3, 3], [3, 6], [4, 9]], 52), Q = vao(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), [[2, 0]], 8), M = 5 * 720, buf = new Float32Array(M * 8), B = vao(buf, [[4, 0], [4, 4]], 32, g.DYNAMIC_DRAW);
  let W = 1, H = 1, R = 1, V, eye;
  const project = p => { const w = V[3] * p[0] + V[7] * p[1] + V[11] * p[2] + V[15]; return [((V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12]) / w * .5 + .5) * W, (.5 - (V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13]) / w * .5) * H]; };
  return { render({ b, m, t, yaw = 0, pitch = 0, ways = 0 }) {
    const w = canvas.clientWidth, h = canvas.clientHeight; R = Math.min(devicePixelRatio || 1, 2); if (canvas.width !== Math.round(w * R) || canvas.height !== Math.round(h * R)) { canvas.width = hud.width = Math.round(w * R); canvas.height = hud.height = Math.round(h * R); } W = w; H = h;
    // on narrow screens the camera moves closer and follows the cloud
    const asp = w / h, near = clamp((2.05 - asp) / .9), cx = lerp(-.05, clamp(place(b), -5.5, 5.2), near), ph = .50 + .05 * Math.sin(t * .23) + yaw, th = clamp(.17 + pitch, -.12, 1.1), D = lerp(16.4 * Math.max(1, 2.2 / Math.max(asp, 2.05)), 17.5, near), fov = 33 * Math.PI / 180;
    const O = [cx, -.05, 0], f = [Math.sin(ph) * Math.cos(th), Math.sin(th), Math.cos(ph) * Math.cos(th)]; eye = O.map((o, i) => o + f[i] * D); const r = norm(cross([0, 1, 0], f)), u = cross(f, r), F = 1 / Math.tan(fov / 2);
    V = mul([F / asp, 0, 0, 0, 0, F, 0, 0, 0, 0, -1.02, -1, 0, 0, -1.01, 0], [r[0], u[0], f[0], 0, r[1], u[1], f[1], 0, r[2], u[2], f[2], 0, -dot(r, eye), -dot(u, eye), -dot(f, eye), 1]);
    const unit = H * R * F / 2; // pixels per world unit at distance 1
    g.viewport(0, 0, canvas.width, canvas.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST);
    const { s, d } = shape(m, b), cxw = place(b), inNet = ss(0, 1, b) * (1 - ss(16, 17, b)), wob = .10 * Math.sin(t * .35);
    const pts = (org, S_, D_, sc, al, n) => { g.useProgram(P.p); g.uniformMatrix4fv(P.u.V, false, V); g.uniform3fv(P.u.org, org); g.uniform1f(P.u.s, S_); g.uniform1f(P.u.d, D_); g.uniform1f(P.u.sc, sc); g.uniform1f(P.u.yaw, (YAW + wob) * ss(.2, .9, D_)); g.uniform1f(P.u.pit, .10 * D_); g.uniform1f(P.u.time, t); g.uniform1f(P.u.px, R); g.uniform1f(P.u.size, .062 * unit); g.uniform1f(P.u.al, al); g.uniform3fv(P.u.slate, SLATE); g.bindVertexArray(A.v); g.drawArrays(g.POINTS, 0, n); };
    const pane = (j, k) => { const q = ways && (j === 8 || j === 12) ? ways : 0, hot = Math.exp(-(((j - b) / .8) ** 2)); g.useProgram(S.p); g.uniformMatrix4fv(S.u.V, false, V); g.uniform1f(S.u.h, HS); g.uniform3fv(S.u.tint, [lerp(.62, .98, q), lerp(.78, .56, q), lerp(.98, .46, q)]); g.uniform3fv(S.u.rim, [lerp(.36, .89, q), lerp(.58, .31, q), lerp(.94, .17, q)]); g.bindVertexArray(Q.v);
      for (const [o, e, a] of [[-.05, .55, .5], [.05, 1, 1]]) { g.uniform3fv(S.u.org, [X(j) + o * Math.sign(f[0] || 1), 0, 0]); g.uniform1f(S.u.edge, e * lerp(.62, .95, Math.max(hot, q))); g.uniform1f(S.u.dens, a * lerp(.075, .20, Math.max(hot * .8, q * .8))); g.uniform1f(S.u.k, k); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); } };
    // where noise comes from and where images live, always faintly there
    const ends = [() => pts([XN, 0, 0], 0, 0, .58, .30 * ss(.3, 1.5, b) + .001, 2200), () => pts([XM, 0, 0], 1, 1, .60, .20 * (1 - ss(16, 16.9, b)), 3600)];
    // the path so far: five round lines, grey and twisted until the network knows what the image is
    let n = 0; const T = [0, 1, 2, 3, 4].map(i => turn(MAN(0, (4.5 - i) / 5), YAW, .1).map(v => v * .6)); for (let i = 0; i < 5; i++) for (let k = 0; k < 720; k++) { const q = -2.2 + k / 719 * 19.2; if (q > b - .15) break; const z = [q - .7, q, q + .7].reduce((a, v) => a + shape(m, Math.max(0, v)).s, 0) / 3, e = ss(0, 1, z), a = q * .6 + i * 1.2566 + t * .16, w_ = .52 * ss(-3.4, 1, q), y = ss(13, 17, q), h_ = ss(.12, .65, z), o = n * 8;
      buf[o] = lerp(X(q), XM + T[i][0], ss(14.5, 17, q)); buf[o + 1] = lerp(lerp(w_ * Math.sin(a), (2 - i) * .62, e), T[i][1], y); buf[o + 2] = lerp(lerp(w_ * Math.cos(a), 0, e), T[i][2], y); buf[o + 3] = .085 * unit; for (let j = 0; j < 3; j++) buf[o + 4 + j] = lerp(lerp(SLATE[j], .68, .45), COL[i][j], h_); buf[o + 7] = ss(-2.2, -.4, q) * lerp(.55, .95, h_) * (1 - .75 * ss(b - 2.6, b - .4, q)); n++; }
    const lines = () => { if (!n) return; g.bindVertexArray(B.v); g.bindBuffer(g.ARRAY_BUFFER, B.b); g.bufferSubData(g.ARRAY_BUFFER, 0, buf.subarray(0, n * 8)); g.useProgram(L.p); g.uniformMatrix4fv(L.u.V, false, V); g.uniform1f(L.u.px, R); g.drawArrays(g.POINTS, 0, n); };
    // painter's order along the network, from the far end to the near end
    const items = [[XN - .1, ends[0]], [XM, ends[1]], [cxw + .02, () => { lines(); pts([cxw, 0, 0], s, d, lerp(.58, .60, d) * lerp(1, .86, inNet), .95, N); }], ...Array.from({ length: 16 }, (_, j) => [X(j + 1), () => pane(j + 1, 1)])]; items.sort((a, q) => (a[0] - q[0]) * (f[0] >= 0 ? 1 : -1)).forEach(i => i[1]());
    // markers and pictures
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, w, h); const z = clamp(w / 1100, .62, 1);
    if (ways > 0) [8, 12].forEach(j => { const [x, y0] = project([X(j), HS + .5, 0]), q = 17 * z, y = y0; c.globalAlpha = ways; c.shadowColor = 'rgba(226,80,44,.5)'; c.shadowBlur = 14; [['#F4825F', -1], ['#E2502C', 1]].forEach(([k, d_]) => { c.fillStyle = k; c.beginPath(); c.moveTo(x, y - 1.3 * q); c.lineTo(x + d_ * q * .8, y); c.lineTo(x, y + 1.3 * q); c.fill(); c.shadowBlur = 0; }); c.globalAlpha = 1; });
    const o = ss(16.3, 17, b); if (o > 0) [[.16, .88, 0, -1.6, 2.35], [.50, .72, 1, -.1, 2.55], [.84, .52, 2, 1.4, 2.35]].forEach(([u_, v_, i, dx, dy]) => { const p = turn(MAN(u_, v_), YAW + wob, .1).map((q, j) => q * .6 + (j ? 0 : XM)), [x, y] = project(p), [X1, Y1] = project([p[0] * .3 + (XM + dx) * .7, dy, .4]), k = 1 - (1 - o) ** 3, sz = 74 * z * lerp(.3, 1, k), X2 = lerp(x, X1, k), Y2 = lerp(y, Y1, k); c.globalAlpha = o; c.strokeStyle = c.fillStyle = '#13243C'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(X2, Y2); c.stroke(); c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); if (pictures[i]?.complete && pictures[i].naturalWidth) { c.save(); c.beginPath(); c.roundRect(X2 - sz / 2, Y2 - sz / 2, sz, sz, 6); c.clip(); c.drawImage(pictures[i], X2 - sz / 2, Y2 - sz / 2, sz, sz); c.restore(); } c.globalAlpha = 1; });
    c.font = `600 ${Math.round(lerp(14, 18, clamp((w - 400) / 700)))}px "Avenir Next",Avenir,"Segoe UI",Roboto,sans-serif`; c.textAlign = 'center'; c.fillStyle = '#50627B'; [['noise', XN], ['images', XM]].forEach(([s_, x_]) => { const [x, y] = project([x_, -2.15, 0]); c.fillText(s_, x, y + 14); });
  } };
}
