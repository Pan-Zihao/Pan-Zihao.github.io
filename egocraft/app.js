(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/* ---------- one video, many regions ----------
   Input and output live in the same video file, so they are always on the same frame. */
const FS = `precision highp float; varying vec2 q; uniform sampler2D T; uniform vec4 A,B,crop; uniform vec2 R,grid,px; uniform float cell,slide,prog,vt; uniform vec4 trail[14];
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*p.y*91.7+p.x); }
vec3 at(vec4 r,vec2 u){ return texture2D(T,clamp(r.xy+u*r.zw,r.xy+px,r.xy+r.zw-px)).rgb; }
void main(){
  vec2 c=floor(q*R/cell), cc=(c+.5)*cell/R; float n=h(c), m, e=0.;
  vec2 u=crop.xy+q*crop.zw;
  if(slide>=0.){ float d=(cc.x-slide)*R.x/cell+(n-.5)*2.6; m=step(0.,d); e=(1.-smoothstep(0.,1.1,abs(d)))*.5; }
  else if(vt>=0.){ vec2 uc=crop.xy+cc*crop.zw, t=floor(uc*grid); float s=h(t+7.)*.75, k=clamp((vt-.35-s)/.75,0.,1.)*(1.-clamp((vt-4.55-s*.3)/.32,0.,1.)); float f=k*1.25-n*.95-.14; m=step(.001,f); e=step(.001,f)*(1.-smoothstep(0.,.16,f))*step(k,.999);
    float r=0.; for(int i=0;i<14;i++){ float d=length((cc-trail[i].xy)*R)/max(trail[i].z,1.); r=max(r,trail[i].w*(1.-smoothstep(.55,1.,d))); }
    float g=r-n*.72-.08; if(g>0.){ m=0.; e=max(e,(1.-smoothstep(0.,.10,g))*.8); } }
  else { float d=length((cc-.5)*vec2(1.,R.y/R.x)); float f=prog*1.7-d*.9-n*.45; m=step(0.,f)*step(.0001,prog); m=max(m,step(.9999,prog)); e=m*(1.-smoothstep(0.,.13,f))*step(prog,.999); }
  vec3 col=mix(at(A,u),at(B,u),m);
  vec3 tint=n>.62?vec3(1.,.65,.17):(n>.3?vec3(.28,.62,.71):vec3(.91,.95,.96));
  gl_FragColor=vec4(mix(col,tint,e*.85),1.); }`;
const VS = 'attribute vec2 p; varying vec2 q; void main(){ q=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }';

const stages = [];
const mkVideo = () => { const v = el('video', { muted: true, loop: true, playsInline: true, preload: 'auto' }); v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.className = 'src'; v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-9'; v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; document.body.append(v); return v; };

class Stage {
  constructor(box, btn) {
    this.box = box; this.v = mkVideo(); this.on = false; this.paused = still; this.fresh = false; this.anim = 0; this.src = null; this.want = null; stages.push(this);
    const mark = () => { this.fresh = true; if (this.v.requestVideoFrameCallback) this.v.requestVideoFrameCallback(mark); };
    this.rvfc = !!this.v.requestVideoFrameCallback; if (this.rvfc) this.v.requestVideoFrameCallback(mark);
    this.v.addEventListener('loadeddata', () => { this.fresh = true; this.first = true; this.box.classList.remove('loading'); this.sync(); });
    if (btn) { this.btn = btn; this.label(); btn.addEventListener('click', e => { e.stopPropagation(); this.paused = !this.paused; this.label(); this.sync(); }); }
    new IntersectionObserver(es => { this.on = es[es.length - 1].isIntersecting; if (this.on && this.want) { this.load(this.want); this.want = null; } this.sync(); }, { rootMargin: '200px' }).observe(box);
  }
  label() { this.btn.classList.toggle('off', this.paused); this.btn.setAttribute('aria-label', this.paused ? 'Play video' : 'Pause video'); }
  set(src) { if (this.on) this.load(src); else this.want = src; }
  load(src) { if (src === this.src) return; this.src = src; this.ready = false; this.box.classList.add('loading'); if (this.clear) this.clear(); this.v.src = src; this.v.load(); }
  sync() { if (this.on && !this.paused && !document.hidden) { const p = this.v.play(); if (p) p.catch(() => {}); } else this.v.pause(); }
  live() { return this.on && this.v.readyState >= 2 && (this.first || this.anim > 0 || (this.rvfc ? this.fresh : !this.v.paused)); }
  tick(dt) { if (!this.live()) return; this.draw(dt); this.fresh = false; this.first = false; this.ready = true; }
}

class GL extends Stage {
  constructor(box, canvas, o) {
    super(box, o.btn); this.c = canvas; this.o = Object.assign({ cell: 20, A: [0, 0, 1, .5], B: [0, .5, 1, .5], grid: [1, 1], cover: false }, o);
    this.A = this.o.A; this.B = this.o.B; this.slide = -1; this.prog = 0; this.trail = Array.from({ length: 14 }, () => [0, 0, 1, 0]); this.ti = 0;
    const g = this.g = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
    if (g) this.init(); else this.x = canvas.getContext('2d');
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.dead = true; }); canvas.addEventListener('webglcontextrestored', () => { this.dead = false; this.init(); this.first = true; });
    new ResizeObserver(() => { this.size(); this.first = true; }).observe(canvas); this.size();
  }
  init() {
    const g = this.g, sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS) && !g.isContextLost()) console.error(g.getShaderInfoLog(x)); return x; };
    const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
    this.u = {}; for (const n of ['A', 'B', 'crop', 'R', 'grid', 'px', 'cell', 'slide', 'prog', 'vt', 'trail']) this.u[n] = g.getUniformLocation(p, n);
  }
  size() { const r = this.c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); this.k = d; const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; } }
  draw(dt) {
    const v = this.v, w = this.c.width, h = this.c.height, vw = v.videoWidth, vh = v.videoHeight; let crop = [0, 0, 1, 1];
    if (this.o.cover) { const a = (vw * this.A[2]) / (vh * this.A[3]), b = w / h; crop = b > a ? [0, (1 - a / b) / 2, 1, a / b] : [(1 - b / a) / 2, 0, b / a, 1]; }
    if (!this.g) { const r = this.slide >= 0 || this.o.cover ? this.B : (this.prog > .5 ? this.B : this.A), d = (R, x0, x1) => this.x.drawImage(v, (R[0] + (crop[0] + x0 * crop[2]) * R[2]) * vw, (R[1] + crop[1] * R[3]) * vh, (x1 - x0) * crop[2] * R[2] * vw, crop[3] * R[3] * vh, x0 * w, 0, (x1 - x0) * w, h); d(r, 0, 1); if (this.slide > 0) d(this.A, 0, this.slide); return this.step(dt); }
    if (this.dead) return; const g = this.g, u = this.u; g.viewport(0, 0, w, h);
    if (this.fresh || this.first || !this.rvfc) g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, v);
    g.uniform4fv(u.A, this.A); g.uniform4fv(u.B, this.B); g.uniform4fv(u.crop, crop); g.uniform2f(u.R, w, h); g.uniform2fv(u.grid, this.o.grid); g.uniform2f(u.px, .75 / vw, .75 / vh); g.uniform1f(u.cell, this.o.cell * this.k); g.uniform1f(u.slide, this.slide); g.uniform1f(u.prog, this.prog); g.uniform1f(u.vt, this.o.cover ? (still ? 2 : v.currentTime) : -1); g.uniform4fv(u.trail, this.trail.flat());
    g.drawArrays(g.TRIANGLES, 0, 3); this.step(dt);
  }
  step(dt) { if (this.onstep) this.onstep(dt); }
}

let last = 0; const loop = t => { const dt = Math.min(.1, (t - last) / 1000); last = t; for (const s of stages) s.tick(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
document.addEventListener('visibilitychange', () => stages.forEach(s => s.sync()));

/* ---------- cover ---------- */
{ const cv = $('#cover'), sm = matchMedia('(max-width: 640px)').matches, s = new GL(cv, $('#wall'), { btn: $('.pause', cv), cover: true, grid: sm ? [2, 4] : [4, 4], cell: sm ? 15 : 24 });
  s.set(sm ? 'media/cover-sm.mp4' : 'media/cover-lg.mp4'); let lx = -1, ly = -1;
  s.onstep = dt => { let a = 0; for (const p of s.trail) { p[3] = Math.max(0, p[3] - dt * 1.15); if (p[3] > 0) a = 1; } s.anim = a; };
  for (const ev of ['pointerdown', 'pointermove']) cv.addEventListener(ev, e => { const r = s.c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (Math.hypot((x - lx) * r.width, (y - ly) * r.height) < 26) { const p = s.trail[(s.ti + 13) % 14]; p[3] = Math.max(p[3], .9); return; } lx = x; ly = y; s.trail[s.ti] = [x, y, (sm ? 78 : 150) * s.k, 1]; s.ti = (s.ti + 1) % 14; s.anim = 1; }, { passive: true }); }

/* ---------- groups of buttons ---------- */
const group = (box, items, make, pick) => { const bs = items.map((it, i) => { const b = make(it, i); b.type = 'button'; b.addEventListener('click', () => sel(i)); return b; }); box.replaceChildren(...bs); const sel = i => { bs.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); pick(items[i], i); }; return sel; };
const tab = it => el('button', { textContent: it.name || it });
const quote = (p, t) => { p.textContent = t; };

/* ---------- film ---------- */
{ const box = $('.film'), v = $('#movie'), b = $('#play'); b.addEventListener('click', () => { v.controls = true; box.classList.add('playing'); v.play(); v.focus(); }); }

/* ---------- try it: hotbar ---------- */
const CRAFT = [
  { name: 'Potted plant', id: 'plant', items: [
    ['hands', 'Empty hands', 'Remove the potted plant in the terracotta pot, the white scissors trimming it, and any cut leaves on the desk.'],
    ['source', 'Plant', 'The original recording: trimming a potted plant with white scissors.'],
    ['replace', "Witch's basket", "Replace the potted green plant with an enchanted woven wicker witch's basket filled with glowing purple moss and potion sprigs."],
    ['world1', 'Potting shed', 'Place a potted green plant in a terracotta pot held by my left hand while my right trims it with white scissors. Change the work surface to hammered copper and move the background to a rustic potting shed lined with clay pots.'],
    ['world2', 'Nautical cabin', 'Have my left hand steady a potted green plant while my right trims it with white scissors. Give my hands very dark brown skin, switch the surface to matte black soapstone, and set the room in a nautical cabin with navy walls.']] },
  { name: 'Ironing', id: 'iron', items: [
    ['hands', 'Empty hands', 'Remove the dark navy blue trousers on the ironing board and the black electric iron held in my right hand.'],
    ['source', 'Trousers', 'The original recording: ironing navy blue trousers.'],
    ['replace', 'Royal banner', 'Replace the folded navy blue trousers held by the left hand with a folded purple velvet royal heraldic banner featuring an embroidered gold griffin.'],
    ['world1', 'Potion wall', 'Add navy blue trousers on the surface and an electric iron held in my right hand pressing them. Coat my hands in glowing liquid gold, change the ironing board to a potion-stained oak table, and line the background walls with glowing potion bottles.'],
    ['world2', 'Gingerbread', 'Add dark navy blue trousers laid out and pressed with an electric iron in my right hand. Change the ironing board to a table made of colorful toy building bricks, and set the room in a whimsical gingerbread kitchen with lollipop trees outside.']] },
  { name: 'Cutlery', id: 'cutlery', items: [
    ['hands', 'Empty hands', "Please remove the bunch of metal cutlery I'm handling in both hands."],
    ['source', 'Cutlery', 'The original recording: sorting a bunch of metal cutlery.'],
    ['replace', 'Clock keys', 'Replace the bundle of cutlery with a bundle of ornate brass steampunk clock-winding and skeleton keys.'],
    ['world1', 'Space age', 'Place a bunch of futuristic chrome cutlery in my left hand for my right hand to sort. Turn my hands and forearms into titanium-gray robotic limbs with visible wiring, and set the scene in a 1960s space-age room around a chrome table with a holographic edge.'],
    ['world2', 'Stone hall', 'Add a bunch of metal cutlery held in my left hand and sorted by my right hand. Change the countertop into a dark wooden table carved with glowing runes, and set the room in a grand stone hall lit by floating candles.']] },
  { name: 'Drawing', id: 'draw', items: [
    ['hands', 'Empty hands', 'Remove the small rectangular paper card, the cardboard backing underneath it, and the white pen my right hand is using.'],
    ['source', 'Paper card', 'The original recording: drawing on a small paper card.'],
    ['replace', 'Rune tablet', 'Replace the small paper card held by the left hand with a thin rectangular obsidian rune tablet.'],
    ['world1', 'Bronze hands', 'Put a small cardboard-backed paper card held by my left hand while my right hand draws with a white pen. Turn my hands into weathered bronze with green verdigris patina, and replace the desk with an old painted wooden door on trestles.'],
    ['world2', 'Crayon desk', 'Give my arms and hands vivid rainbow-striped skin, and turn the countertop into a playful scribble tabletop covered in wax crayon marks. Place a cardboard-backed paper card held by my left hand while my right hand draws on it with a white pen.']] }];
{ const box = $('#craft-stage'), REG = [[0, 0], [.5, 0], [0, 1 / 3], [.5, 1 / 3], [0, 2 / 3]].map(([x, y]) => [x, y, .5, 1 / 3]);
  const s = new GL(box, $('canvas', box), { btn: $('.pause', box), A: REG[0], B: REG[0], cell: 22 }); let auto = true;
  s.onstep = dt => { if (s.anim) { s.prog = Math.min(1, s.prog + dt / .95); if (s.prog >= 1) { s.A = s.B; s.prog = 0; s.anim = 0; s.first = true; } } };
  const item = (it, i) => { quote($('#craft-prompt'), it[2]); const B = REG[i]; if (!s.ready || still) { s.A = s.B = B; s.prog = 0; s.anim = 0; s.first = true; } else { if (s.anim) s.A = s.prog > .5 ? s.B : s.A; s.B = B; s.prog = 0.0001; s.anim = 1; } };
  let pick, n = 0; const clip = c => { box.style.backgroundImage = `url(img/c-${c.id}.jpg)`; s.ready = false; s.c.style.opacity = 0; s.set(`media/craft-${c.id}.mp4`); pick = group($('#craft-bar'), c.items, it => el('button', {}, el('img', { src: `img/c-${c.id}-${it[0]}.jpg`, alt: '', width: 144, height: 144, loading: 'lazy' }), it[1]), item); pick(0); };
  s.v.addEventListener('loadeddata', () => { s.c.style.opacity = 1; });
  group($('#craft-tabs'), CRAFT, tab, clip)(0);
  // until someone picks an item, the hands try the worlds one by one
  for (const t of ['pointerdown', 'keydown']) $('#craft').addEventListener(t, () => { auto = false; });
  if (!still) setInterval(() => { if (auto && s.on && s.ready && !s.paused && !document.hidden) { const r = box.getBoundingClientRect(); if (r.top < innerHeight * .6 && r.bottom > innerHeight * .3) pick(n = (n + 1) % 5); } }, 3200); }

/* ---------- demos ---------- */
const DEMO = [
  { name: 'New worlds', items: [
    ['cart', 'Cartoon supermarket', 'Put white four-fingered cartoon gloves on my hands and transform the supermarket into a vibrant, cel-shaded cartoon aisle. Add a stylized metal shopping cart filled with items, held and pushed forward by both hands.'],
    ['potion', 'Alchemy table', 'Place an enchanted purple potion bowl in my left hand holding an orange-and-white juicing insert with cucumber slices. Turn the counter into a potion-stained dark oak alchemy table, and line the walls with carved shelves of glowing jars, scrolls, and vintage bottles.'],
    ['robot', 'Copper robot kitchen', 'Put an ornate cast-iron pan of simmering broth and meat in my left hand and a brass ladle in my right. Turn my hands into copper-plated robotic limbs, change the counter to riveted verdigris copper, and add exposed pipes and gauges to the kitchen.'],
    ['boat', 'Sailboat deck', 'Have both hands fit a white cloth shirt onto the blue plastic hanger. Change the floor to weathered teak ship decking and set the background on an open sailboat deck with ocean views and rigging.'],
    ['rainbow', 'Rainbow hallway', 'Add a whimsical yellow cleaning rag into my right hand as it wipes down the fan grille. Give my hands and arms a smooth pastel claymation look, and cover the hallway walls and floor in vibrant rainbow stripes with confetti.', 1],
    ['kitchen', 'Hacienda kitchen', 'Add a black frying pan with sautéing onions onto the induction stove, with a wooden spatula in my right hand stirring it. Change the worktop to gray slate and set the background in a Mexican hacienda kitchen with colorful tiles and clay pots.'],
    ['cabin', 'Boat cabin', 'Put a black and silver clothes iron in my right hand as it presses and glides over the maroon shirt. Give my hands and arms very fair skin, switch the ironing board to a warm walnut desk with a leather pad, and set the room in a wooden sailboat cabin.'],
    ['ruin', 'Castle ruins', 'Add a brown cardboard shipping box on the floor with my right hand resting on top. Turn my hands and arms into weathered bronze statue metal with green patina, and move the setting to crumbling castle ruins with stone flagstones.']] },
  { name: 'Add', items: [
    ['iron', 'Kurti and iron', 'Add the printed beige kurti on the bed and the white and yellow iron held in the right hand as it presses the garment.'],
    ['tags', 'Price tags', 'Add the sheet of printed red-and-white price tags held upright by the left hand as the right hand aligns a punch along its edge.'],
    ['pencil', 'Pencil box', 'Add a tall yellow pencil box with cartoon graphics held and turned in both hands, being wiped with a small white tissue.'],
    ['towel', 'Dish towel', 'Add a blue and white checkered dish towel held in the right hand, wiping down the white mug held in the left hand.', 1],
    ['punch', 'Hole punch', "Add a printed white cardstock sheet held in the left hand and a silver handheld hole puncher operated by the right hand to punch holes along the paper's edge."],
    ['paper', 'Sheet of paper', 'Add a white sheet of paper into both hands as they fold, roll, and manipulate it above the charcoal grill.']] },
  { name: 'Remove', items: [
    ['shirt', 'Plaid shirt', 'Please remove the light blue and white plaid shirt being folded on the striped mat.'],
    ['rose', 'Rose bouquet', 'Remove the large bouquet of red satin roses wrapped in black paper, along with the gold crown, red ribbon, and the blue hot glue gun.', 1],
    ['wok', 'Wok and food', 'Remove the black wooden-handled wok, the food cooking inside it, and the metal spatula stirring it, leaving the burner beneath it empty.'],
    ['jug', 'Jug and heat gun', 'Remove the green plastic water jug from my left hand and the blue heat gun with its cord from my right hand.'],
    ['mat', 'Desk mat', 'Erase the blue cartoon cat mat on the desk and the pink lint roller being used on it.'],
    ['dough', 'Dough bucket', 'Please erase the bread machine bucket with the dough inside and the white plastic measuring spoon held in my right hand.']] },
  { name: 'Replace', items: [
    ['hairbrush', 'Cleaver to hairbrush', 'Replace the metal cleaver in the right hand with a black paddle hairbrush held upright by its handle.'],
    ['shield', 'Wheel to shield', 'Replace the steering wheel with an ornate bronze fantasy shield featuring a dragon-head boss and leather-wrapped rim.'],
    ['baguette', 'Package to baguette', 'Replace the black plastic-wrapped package in the left hand with a fresh crusty French baguette with a paper band around its middle.'],
    ['tome', 'Cushion to grimoire', 'Replace the patterned rectangular cushion held by the left hand with a large leather-bound fantasy grimoire with brass clasps.'],
    ['cog', 'Plate to cogwheel', 'Replace the white floral plate with a large flat steampunk brass cogwheel holding the chopped onions.'],
    ['shell', 'Wok to turtle shell', 'Replace the black wok with a deep dragon turtle carapace fitted with a carved bone handle held by the left hand.']] }];
{ const box = $('#demo-stage'), cv = $('canvas', box), cut = $('.cut', box), rg = $('input', box), s = new GL(box, cv, { btn: $('.pause', box), cell: 12 }); let sweep = 0, touched = false, drag = false;
  const put = x => { s.slide = clamp(x); s.first = true; rg.value = Math.round(s.slide * 100); const b = box.getBoundingClientRect(), c = cv.getBoundingClientRect(); cut.style.left = (c.left - b.left + s.slide * c.width) + 'px'; };
  const shape = w43 => { cv.style.aspectRatio = w43 ? '4/3' : '7/4'; s.size(); put(s.slide < 0 ? .5 : s.slide); };
  const clip = it => { quote($('#demo-prompt'), it[2]); box.style.backgroundImage = `url(img/p-${it[0]}.jpg), url(img/t-${it[0]}.jpg)`; cv.style.opacity = 0; shape(it[3]); s.set(`media/demo-${it[0]}.mp4`); if (!touched && !still) { sweep = .0001; s.anim = 1; } };
  s.v.addEventListener('loadeddata', () => { cv.style.opacity = 1; });
  s.onstep = dt => { if (sweep > 0) { sweep += dt; const k = sweep; put(k < .5 ? .5 : k < 2.6 ? .5 + .34 * Math.sin((k - .5) / 2.1 * Math.PI * 2) : .5); if (k >= 2.6) { sweep = 0; s.anim = 0; } } };
  const move = e => { const c = cv.getBoundingClientRect(); put((e.clientX - c.left) / c.width); };
  box.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = touched = true; sweep = 0; s.anim = 0; try { box.setPointerCapture(e.pointerId); } catch (_) {} move(e); }); box.addEventListener('pointermove', e => { if (drag) move(e); }); for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, () => { drag = false; });
  rg.addEventListener('input', () => { touched = true; sweep = 0; s.anim = 0; put(rg.value / 100); }); new ResizeObserver(() => put(s.slide)).observe(box);
  group($('#demo-tabs'), DEMO, tab, t => { const th = $('#demo-thumbs'); th.scrollLeft = 0; group(th, t.items, it => el('button', {}, el('img', { src: `img/t-${it[0]}.jpg`, alt: '', width: 360, height: 206, loading: 'lazy' }), it[1]), clip)(0); })(0); }

/* ---------- plain canvases that show regions of one video ---------- */
class Panels extends Stage {
  constructor(box, list) { super(box, null); this.list = list; list.forEach(p => { p.x = p.c.getContext('2d'); }); new ResizeObserver(() => { this.first = true; }).observe(box); }
  clear() { for (const { c, x } of this.list) x.clearRect(0, 0, c.width, c.height); }
  draw(dt) { const v = this.v, W = v.videoWidth, H = v.videoHeight, d = Math.min(devicePixelRatio || 1, 2); for (const { c, x, r } of this.list) { const w = Math.min(Math.round(c.clientWidth * d), Math.round(r[2] * W)), h = Math.round(w * r[3] * H / (r[2] * W)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } x.drawImage(v, r[0] * W, r[1] * H, r[2] * W, r[3] * H, 0, 0, w, h); } if (this.onstep) this.onstep(dt); }
}

/* ---------- comparison ---------- */
const CMP = [
  { name: 'Colander', id: 'sieve', ours: 'colander held, room changed', bad: ['colander not in hand', 'old kitchen wall remains', 'colander not in hand'], p: 'Give my arms and hands shimmering iridescent fairy skin, swap the counter for a medieval oak trestle table, and turn the kitchen into a stone chamber with tapestries and torches. Add a white square colander held steadily in my left hand.' },
  { name: 'Mop', id: 'mop', ours: 'mop in hand, motion kept', bad: ['motion changed', 'motion changed', 'no mop'], p: 'Give my hands and forearms pale, heavily freckled skin with prominent knuckles as I mop weathered boat-deck planks back and forth using a long wooden-handled string mop held in both hands.' },
  { name: 'T-shirt', id: 'tatami', ours: 'shirt folded, motion kept', bad: ['motion changed', 'motion changed', 'no t-shirt'], p: 'Place a gray t-shirt into both hands to fold lengthwise over a low lacquered red tea table, and change the room into a traditional tatami room with woven straw mats and shoji sliding doors.' },
  { name: 'Iron', id: 'press', ours: 'iron in hand, in sync', bad: ['hand out of sync', 'motion changed', 'iron floats in mid-air'], p: 'Add a silver and black clothing iron held in my right hand hovering over the blue shirt. Give my hands and forearms fine black cherry blossom tattoos, and turn the bedroom into a Victorian room with charcoal damask wallpaper.' },
  { name: 'Plaid shirt', id: 'shirt', ours: 'shirt gone, hands intact', bad: ['hands erased', 'hands erased', 'shirt not fully removed'], p: 'Please remove the light blue and white plaid shirt being folded on the striped mat.' },
  { name: 'Robot cook', id: 'robot', ours: 'pan and ladle in hand', bad: ['pan not in hand', 'motion changed', 'one hand unchanged, no ladle'], p: 'Put an ornate cast-iron pan of simmering broth and meat in my left hand and a brass ladle in my right. Turn my hands into copper-plated robotic limbs, change the counter to riveted verdigris copper, and add exposed pipes and gauges to the kitchen.' }];
{ const g = $('#cmp-grid'), T = 1 / 3, defs = [['EgoCraft-4step', 'c-ours', [0, 0, 2 * T, 2 * T]], ['Input', 'c-src', [2 * T, 0, T, T]], ['HappyHorse 1.0', 'bad', [2 * T, T, T, T]], ['FLUX Video Edit', 'bad', [0, 2 * T, T, T]], ['Kling 3.0 Omni', 'bad', [T, 2 * T, T, T]]];
  const list = defs.map(([n, k, r]) => { const c = el('canvas', { width: 640, height: 360 }), note = el('span'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', n); g.append(el('figure', { className: k }, el('div', { className: 'frame' }, c), el('figcaption', {}, el('b', { textContent: n }), note))); return { c, r, note }; }); const say = el('p', { className: 'prompt', id: 'cmp-prompt' }); say.setAttribute('aria-live', 'polite'); const more = el('p', { className: 'aside' }, 'These cases are selected. Success rates over all 400 edits are in ', el('a', { href: '#results', textContent: 'Results' }), '.'); $('.c-ours', g).append(say, more);
  const s = new Panels(g, list); group($('#cmp-tabs'), CMP, tab, it => { quote(say, it.p); [it.ours, '', ...it.bad].forEach((t, i) => { list[i].note.textContent = t; }); list[0].c.style.backgroundImage = `url(img/t-${it.id}.jpg)`; s.set(`media/cmp-${it.id}.mp4`); })(0); }

/* ---------- streaming ---------- */
{ const box = $('#stream'), ch = $('#chunks'), cs = Array.from({ length: 8 }, () => el('i')), li = $$('#ledger li'); ch.append(...cs);
  const s = new Panels(box, $$('canvas', box).map(c => ({ c, r: c.dataset.r.split(',').map(Number) }))); s.set('media/stream-cart.mp4'); const at = [.3, .9, 1.5, 3.0];
  s.onstep = () => { const t = s.v.currentTime; cs.forEach((c, i) => c.style.setProperty('--p', clamp((t * 24 - i * 17) / (i === 7 ? 5 : 17)))); li.forEach((l, i) => l.classList.toggle('on', still || t > at[i])); }; }

/* ---------- results ---------- */
const RES = [ // name, kind, Add, Combo, Remove, Replace, WSR
  ['EgoCraft-4step', 'ours', 73, 57, 81, 67, 69.3], ['EgoCraft', 'ours', 71, 49, 79, 69, 66.1], ['EgoCraft-Stream', 'ours', 70, 48, 69, 56, 61], ['HappyHorse 1.0', 'com', 55, 44, 58, 44, 50.8], ['MiniMax-H3', 'open', 45, 28, 30, 60, 38.4], ['FLUX Video Edit', 'com', 23, 20, 50, 52, 33.2], ['JoyAI-Video-Edit 1.1', 'open', 44, 19, 26, 42, 31.7], ['Kling 3.0 Omni', 'com', 33, 19, 22, 34, 26.2], ['Kiwi-Edit', 'open', 21, 3, 10, 18, 12.4], ['Ditto', 'open', 5, 2, 0, 0, 2.1], ['Lucy-Edit 1.1 Dev', 'open', 0, 0, 0, 0, 0]];
{ const T = [['Overall', 6], ['Add', 2], ['Combo', 3], ['Remove', 4], ['Replace', 5]], ch = $('#chart');
  const rows = RES.map(r => { const v = el('b'), b = el('div', { className: 'bar-b' }), e = el('div', { className: 'bar-r ' + r[1] }, el('span', { textContent: r[0] }), el('div', { className: 'bar-t' }, b, v)); ch.append(e); return { r, b, v, e }; }); let seen = false, cur = 6;
  const show = () => rows.forEach(({ r, b, v, e }) => { b.style.setProperty('--v', seen || still ? r[cur] : 0); v.textContent = r[cur].toFixed(1); e.title = `${r[0]}: Add ${r[2]}, Combo ${r[3]}, Remove ${r[4]}, Replace ${r[5]}, overall ${r[6]}`; });
  group($('#res-tabs'), T.map(t => ({ name: t[0], k: t[1] })), tab, t => { cur = t.k; show(); })(0);
  new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { seen = true; show(); o.disconnect(); } }, { threshold: .15 }).observe(ch);
  const row = (c, cells, cls) => { const tr = el('tr', { className: cls || '' }); cells.forEach((x, i) => { const d = el(c, { textContent: typeof x === 'number' ? x.toFixed(1) : x }); if (c === 'th') d.scope = 'col'; tr.append(d); }); return tr; };
  $('#table').append(el('thead', {}, row('th', ['Method', 'Add', 'Combo', 'Remove', 'Replace', 'Overall'])), el('tbody', {}, ...RES.map(r => row('td', [r[0], ...r.slice(2)], r[1])))); }

/* ---------- nav, copy ---------- */
{ const bar = $('.bar'), as = $$('.bar a:not(.bar-home)'), secs = as.map(a => $(a.getAttribute('href'))); let q = false;
  const f = () => { q = false; bar.classList.toggle('on', scrollY > innerHeight * .6); let k = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .4) k = i; }); as.forEach((a, i) => { if (i === k) { if (!a.hasAttribute('aria-current')) { a.setAttribute('aria-current', 'true'); if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: a.offsetLeft - 80 }); } } else a.removeAttribute('aria-current'); }); };
  addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(f); } }, { passive: true }); f();
  const c = $('#copy'); c.addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#bib').textContent); c.textContent = 'Copied'; } catch (_) { getSelection().selectAllChildren($('#bib')); c.textContent = 'Selected, press copy'; } setTimeout(() => { c.textContent = 'Copy BibTeX'; }, 1800); }); }
})();
