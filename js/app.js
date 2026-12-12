(() => {
  'use strict';

  const D = window.REMY;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mod = (a, n) => ((a % n) + n) % n;
  const pad2 = n => String(n).padStart(2, '0');

  const landing = $('#landing');
  const state = { view: 'slider', filter: 'all', list: D.projects.slice(), active: 0, lens: 0, lensTarget: 0, sound: true };
  const V = { w: 0, h: 0, sw: 0, sh: 0, cw: 0, ch: 0, mobile: false };
  let dirty = true;

  // view-switch transition: the centre tile resizes, everything else fades in
  const T = {
    p: 1, e: 1, t0: 0, from: { w: 0, h: 0 },
    start(w, h) { this.from = { w, h }; this.p = 0; this.e = 0; this.t0 = performance.now(); },
    tick(now) {
      if (this.p >= 1) return false;
      this.p = clamp((now - this.t0) / 850, 0, 1); const p = this.p;
      this.e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      return true;
    },
    size(centre, W, H) {
      if (this.p >= 1) return { w: W, h: H, op: 1 };
      if (centre) return { w: this.from.w + (W - this.from.w) * this.e, h: this.from.h + (H - this.from.h) * this.e, op: 1 };
      return { w: W, h: H, op: clamp((this.e - .3) / .7, 0, 1) };
    }
  };

  /* ------------------------------------------------------------------
   * Placeholder art (deterministic, so every project keeps its look).
   * Replaced automatically when a project provides `images` in data.js.
   * ---------------------------------------------------------------- */
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
  const artCache = new Map();

  function makeArt(p, k, w, h) {
    const key = `${p.slug}:${k}:${w}x${h}`;
    if (artCache.has(key)) return artCache.get(key);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    const r = rng(hash(p.slug) + k * 7919);
    const hue = (p.hue + k * 23) % 360;

    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `hsl(${hue},62%,${52 + r() * 14}%)`);
    g.addColorStop(.6, `hsl(${(hue + 25) % 360},58%,${28 + r() * 10}%)`);
    g.addColorStop(1, `hsl(${(hue + 50) % 360},55%,${10 + r() * 8}%)`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);

    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const bx = r() * w, by = r() * h * .8, br = (.25 + r() * .5) * Math.max(w, h);
      const rg = x.createRadialGradient(bx, by, 0, bx, by, br);
      rg.addColorStop(0, `hsla(${(hue + r() * 60) % 360},80%,60%,.28)`);
      rg.addColorStop(1, 'hsla(0,0%,0%,0)');
      x.fillStyle = rg; x.fillRect(0, 0, w, h);
    }
    x.globalCompositeOperation = 'source-over';

    // a "subject": shoulders + head, lit from one side
    const cx = w * (.3 + r() * .4), s = Math.min(w, h * .75);
    x.fillStyle = `hsl(${(hue + 10) % 360},30%,${7 + r() * 7}%)`;
    x.beginPath(); x.ellipse(cx, h * 1.02, s * .52, h * .3, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(cx, h * .56, s * .17, s * .22, 0, 0, Math.PI * 2); x.fill();
    const rim = x.createLinearGradient(cx - s * .2, 0, cx + s * .2, 0);
    rim.addColorStop(0, `hsla(${hue},90%,75%,.55)`); rim.addColorStop(.35, 'hsla(0,0%,0%,0)');
    x.fillStyle = rim;
    x.beginPath(); x.ellipse(cx, h * .56, s * .17, s * .22, 0, 0, Math.PI * 2); x.fill();

    // film grain
    const img = x.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - .5) * 26;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    x.putImageData(img, 0, 0);

    const url = c.toDataURL('image/jpeg', .82);
    artCache.set(key, url);
    return url;
  }
  // Cloudinary: ask for a resized copy instead of the multi-MB original (the #1 cause of lag).
  const thumb = (u, w) => {
    if (typeof u !== 'string' || !u.includes('res.cloudinary.com') || !u.includes('/upload/') || /\/w_\d+/.test(u)) return u;
    return u.includes('/q_auto/') ? u.replace('/q_auto/', `/q_auto/w_${w},c_limit/`) : u.replace('/upload/', `/upload/w_${w},c_limit/`);
  };
  const coverOf = p => (p.images && p.images[0] && thumb(p.images[0], 800)) || makeArt(p, 0, 360, 540);
  const imgCache = new Map();          // keeps decoded images alive so tiles never re-download / re-decode
  function warm(src) {
    let i = imgCache.get(src);
    if (!i) { i = new Image(); i.decoding = 'async'; i.src = src; imgCache.set(src, i); i.decode && i.decode().catch(() => {}); }
    return i;
  }

  // Tiles: grayscale/brightness are no longer CSS filters recomputed every frame.
  // A static grayscale image sits under a colour image whose *opacity* is animated (GPU only),
  // plus a black overlay for brightness.
  const perfCss = document.createElement('style');
  perfCss.textContent = `
    .tile { will-change: transform, opacity; transform-origin: 0 0; contain: layout paint; backface-visibility: hidden; }
    .tile img { position: absolute; inset: 0; }
    .tile .tg { filter: grayscale(1); }
    .tile .tc { opacity: 1; }
    .tile .td { position: absolute; inset: 0; background: #000; opacity: 0; pointer-events: none; }
  `;
  document.head.appendChild(perfCss);

  /* ------------------------------------------------------------------
   * Layout metrics
   * ---------------------------------------------------------------- */
  function metrics() {
    V.w = innerWidth; V.h = innerHeight;
    V.mobile = V.w <= 760;
    if (V.mobile) { V.sw = V.w * .62; V.sh = V.sw * 1.5; V.ch = V.h * .36; }
    else { V.sh = clamp(V.h - 257, 240, 1000); V.sw = V.sh * .67; V.ch = V.h * .54; }
    V.cw = V.ch * .67;
    landing.style.setProperty('--tw', V.sw + 'px');
    placeToggleCaret(); placeNavCaret();
    dirty = true;
  }

  /* ------------------------------------------------------------------
   * Pan controller: drag + wheel + inertia + snap (1D or 2D)
   * ---------------------------------------------------------------- */
  class Pan {
    constructor(el, { axes, step, onTap, wheelMul = 1.4 }) {
      Object.assign(this, { el, axes, step, onTap, wheelMul, x: 0, y: 0, vx: 0, vy: 0, drag: null, lastWheel: 0 });
      el.addEventListener('pointerdown', e => this.down(e));
      el.addEventListener('pointermove', e => this.move(e));
      el.addEventListener('pointerup', e => this.up(e));
      el.addEventListener('pointercancel', e => this.up(e, true));
      el.addEventListener('wheel', e => this.wheel(e), { passive: false });
    }
    get hx() { return this.axes.includes('x'); }
    get hy() { return this.axes.includes('y'); }
    down(e) {
      if (e.button > 0) return;
      this.drag = { id: e.pointerId, px: e.clientX, py: e.clientY, t: e.timeStamp, lt: e.timeStamp, moved: 0, target: e.target, vx: 0, vy: 0 };
      this.vx = this.vy = 0; this.goal = null;
      try { this.el.setPointerCapture(e.pointerId); } catch (_) {}
      landing.classList.add('is-grabbing');
      cursor.mode('closed');
    }
    move(e) {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.px, dy = e.clientY - d.py, dt = Math.max(1, e.timeStamp - d.lt) / 1000;
      d.px = e.clientX; d.py = e.clientY; d.lt = e.timeStamp; d.moved += Math.abs(dx) + Math.abs(dy);
      if (d.moved > 6) landing.classList.add('is-dragging');
      if (this.hx) { this.x -= dx; d.vx = d.vx * .5 + (-dx / dt) * .5; }
      if (this.hy) { this.y -= dy; d.vy = d.vy * .5 + (-dy / dt) * .5; }
      dirty = true;
    }
    up(e, cancelled) {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      landing.classList.remove('is-grabbing', 'is-dragging');
      cursor.mode('open');
      if (!cancelled && d.moved < 6 && e.timeStamp - d.t < 600) { this.onTap && this.onTap(d.target); return; }
      const fresh = e.timeStamp - d.lt < 90;
      this.vx = fresh ? d.vx : 0; this.vy = fresh ? d.vy : 0;
    }
    wheel(e) {
      e.preventDefault();
      const k = (e.deltaMode === 1 ? 16 : 1) * this.wheelMul;
      if (this.hx && this.hy) { this.x += e.deltaX * k; this.y += e.deltaY * k; }
      else {
        const dom = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (this.hx) this.x += dom * k; else this.y += dom * k;
      }
      this.vx = this.vy = 0; this.goal = null; this.lastWheel = performance.now(); dirty = true;
    }
    update(dt) {
      if (this.drag) return;
      if (this.goal != null) {              // programmatic glide (detail slider)
        const diff = this.goal - this.x;
        if (Math.abs(diff) < .3) { this.x = this.goal; this.goal = null; } else this.x += diff * (1 - Math.exp(-dt * 8));
        this.vx = 0; dirty = true; return;
      }
      const [sx, sy] = this.step();
      const idle = performance.now() - this.lastWheel > 130;
      let moving = false;
      const axis = (p, v, s) => {
        let pos = this[p], vel = this[v];
        if (Math.abs(vel) > 1) { pos += vel * dt; vel *= Math.exp(-dt * 3.6); moving = true; }
        else vel = 0;
        if (idle && Math.abs(vel) < 260) {
          const target = Math.round(pos / s) * s, diff = target - pos;
          if (Math.abs(diff) > .15) { pos += diff * (1 - Math.exp(-dt * 9)); vel *= .6; moving = true; }
          else if (diff !== 0) { pos = target; moving = true; }
        }
        this[p] = pos; this[v] = vel;
      };
      if (this.hx) axis('x', 'vx', sx);
      if (this.hy) axis('y', 'vy', sy);
      if (moving) dirty = true;
    }
  }

  /* ------------------------------------------------------------------
   * Views
   * ---------------------------------------------------------------- */
  const items = () => state.list;

  const pool = [];                       // recycled tile nodes (view switches reuse them instead of rebuilding)
  function makeTile() {
    const n = document.createElement('div'); n.className = 'tile';
    const mkImg = cls => { const i = new Image(); i.alt = ''; i.draggable = false; i.decoding = 'async'; i.className = cls; return i; };
    const g = mkImg('tg'), c = mkImg('tc'), d = document.createElement('i'); d.className = 'td';
    n.append(g, c, d); n._g = g; n._c = c; n._d = d; n._src = '';
    return n;
  }

  class BaseView {
    constructor(el, opts) {
      this.el = el; this.nodes = new Map(); this.seen = new Set();
      this.pan = new Pan(el, { ...opts, onTap: t => this.tap(t) });
    }
    tap(target) {
      const t = target.closest && target.closest('.tile');
      if (t) openProject(+t.dataset.i, t);
    }
    tile(key, idx) {
      let n = this.nodes.get(key);
      if (!n) {
        n = pool.pop() || makeTile();
        const src = coverOf(items()[idx]);
        if (n._src !== src) { n._g.src = src; n._c.src = src; n._src = src; }
        n.dataset.i = idx; n._w = 0; n._h = 0; n._o = -1; n._co = ''; n._do = '';
        this.el.appendChild(n); this.nodes.set(key, n);
      }
      return n;
    }
    // w/h are the tile's real (final) size; `s` scales it, so resizing never triggers layout or image re-raster
    place(n, w, h, tx, ty, s, gray, bright, op = 1) {
      if (n._w !== w || n._h !== h) { n.style.width = w + 'px'; n.style.height = h + 'px'; n._w = w; n._h = h; }
      n.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
      const co = (1 - gray).toFixed(2); if (co !== n._co) { n._c.style.opacity = co; n._co = co; }
      const dm = (1 - bright).toFixed(2); if (dm !== n._do) { n._d.style.opacity = dm; n._do = dm; }
      if (op !== n._o) { n.style.opacity = op; n._o = op; }
    }
    sweep(seen) {
      for (const [k, n] of this.nodes) if (!seen.has(k)) { n.remove(); this.nodes.delete(k); if (pool.length < 90) pool.push(n); }
      seen.clear();
    }
    clear() { this.nodes.forEach(n => { n.remove(); if (pool.length < 90) pool.push(n); }); this.nodes.clear(); }
  }

  // Horizontal infinite slider
  class SliderView extends BaseView {
    constructor(el) { super(el, { axes: 'x', step: () => [V.sw, V.sh] }); }
    activeIndex() { return mod(Math.round(this.pan.x / V.sw), items().length); }
    centerOn(i) { this.pan.x = i * V.sw; this.pan.vx = 0; this.clear(); }
    render() {
      const n = items().length, W = V.sw, H = V.sh, x = this.pan.x, half = V.w / 2 + W;
      const seen = this.seen, cs = Math.round(x / W);
      const s0 = Math.floor((x - half) / W), s1 = Math.ceil((x + half) / W);
      for (let s = s0; s <= s1; s++) {
        const d = s * W - x;
        const node = this.tile('s' + s, mod(s, n)); seen.add('s' + s);
        const c = clamp(1 - Math.abs(d) / W, 0, 1);
        const m = T.size(s === cs, W, H);
        this.place(node, W, H, V.w / 2 + d - m.w / 2, (V.h - m.h) / 2, m.w / W, 1 - c, .72 + .28 * c, m.op);
      }
      this.sweep(seen);
      ui.scale(W, mod(V.w / 2 - x, W));
    }
  }

  // Vertical infinite list
  class ListView extends BaseView {
    constructor(el) { super(el, { axes: 'y', step: () => [V.sw, V.sh] }); }
    activeIndex() { return mod(Math.round(this.pan.y / V.sh), items().length); }
    centerOn(i) { this.pan.y = i * V.sh; this.pan.vy = 0; this.clear(); }
    render() {
      const n = items().length, W = V.sw, H = V.sh, y = this.pan.y, half = V.h / 2 + H;
      const seen = this.seen, cs = Math.round(y / H);
      const s0 = Math.floor((y - half) / H), s1 = Math.ceil((y + half) / H);
      for (let s = s0; s <= s1; s++) {
        const d = s * H - y;
        const node = this.tile('s' + s, mod(s, n)); seen.add('s' + s);
        const c = clamp(1 - Math.abs(d) / H, 0, 1);
        const m = T.size(s === cs, W, H);
        this.place(node, W, H, (V.w - m.w) / 2, V.h / 2 + d - m.h / 2, m.w / W, 1 - c * .7, .5 + .5 * c, m.op);
      }
      this.sweep(seen);
      ui.edgeY(H, mod(V.h / 2 - y, H));
    }
  }

  // Infinite 2D canvas
  class GridView extends BaseView {
    constructor(el) { super(el, { axes: 'xy', step: () => [V.cw, V.ch], wheelMul: 1 }); }
    idx(c, r) { return mod(c + r * 5, items().length); }
    activeIndex() { return this.idx(Math.round(this.pan.x / V.cw), Math.round(this.pan.y / V.ch)); }
    centerOn(i) { this.pan.x = i * V.cw; this.pan.y = 0; this.pan.vx = this.pan.vy = 0; this.clear(); }
    render() {
      const { x, y } = this.pan, cw = V.cw, ch = V.ch;
      const c0 = Math.round(x / cw), r0 = Math.round(y / ch);
      const nc = Math.ceil(V.w / 2 / cw) + 1, nr = Math.ceil(V.h / 2 / ch) + 1;
      const seen = this.seen;
      for (let c = c0 - nc; c <= c0 + nc; c++) for (let r = r0 - nr; r <= r0 + nr; r++) {
        const key = c + ',' + r, dx = c * cw - x, dy = r * ch - y;
        const node = this.tile(key, this.idx(c, r)); seen.add(key);
        const dist = Math.hypot(dx / cw, dy / ch), col = clamp(1 - dist, 0, 1);
        const m = T.size(c === c0 && r === r0, cw, ch);
        this.place(node, cw, ch, V.w / 2 + dx - m.w / 2, V.h / 2 + dy - m.h / 2, m.w / cw, 1 - col, .4 + .6 * col, m.op);
      }
      this.sweep(seen);
      ui.edgeXY(cw, ch, mod(V.w / 2 - x, cw), mod(V.h / 2 - y, ch));
    }
  }

  /* ------------------------------------------------------------------
   * UI: ticker text, meta, badge, carets, toggles
   * ---------------------------------------------------------------- */
  function swapText(el, text) {
    if (el.dataset.next === text) return;
    el.dataset.next = text;
    if (!el.textContent) { el.textContent = text; return; }
    el.getAnimations().forEach(a => a.cancel());
    const out = el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(110%)' }], { duration: 150, easing: 'ease-in', fill: 'forwards' });
    out.onfinish = () => {
      out.cancel();
      el.textContent = el.dataset.next;
      el.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(.4,0,.15,1)' });
    };
  }

  const LOGOS = { 'Puma': 'puma', 'Under Armour': 'under-armour' };
  const el = {
    scale: $('#tickerScale'), eT: $('#edgeTop'), eB: $('#edgeBottom'), eL: $('#edgeLeft'), eR: $('#edgeRight'),
    badgeImg: $('#badgeImg'), badgeText: $('#badgeText')
  };
  const ui = {
    k: {},
    scale(tw, bx) {
      const k = tw.toFixed(1) + '|' + bx.toFixed(1); if (this.k.s === k) return; this.k.s = k;
      el.scale.style.setProperty('--tw', tw + 'px'); el.scale.style.setProperty('--bx', bx.toFixed(1) + 'px');
    },
    edgeXY(tw, th, bx, by) {
      const k = [tw, th, bx, by].map(v => v.toFixed(1)).join('|'); if (this.k.xy === k) return; this.k.xy = k;
      [el.eT, el.eB].forEach(e => { e.style.setProperty('--tw', tw + 'px'); e.style.setProperty('--bx', bx.toFixed(1) + 'px'); });
      [el.eL, el.eR].forEach(e => { e.style.setProperty('--th', th + 'px'); e.style.setProperty('--by', by.toFixed(1) + 'px'); });
    },
    edgeY(th, by) {
      const k = th.toFixed(1) + '|' + by.toFixed(1); if (this.k.y === k) return; this.k.y = k;
      [el.eL, el.eR].forEach(e => { e.style.setProperty('--th', th + 'px'); e.style.setProperty('--by', by.toFixed(1) + 'px'); });
    }
  };
  const typeStr = p => `${p.type}[${p.count}]`;

  // state updates instantly; the DOM text/badge only follows once scrolling settles for a moment
  let textTimer = 0;
  function setActive(i) {
    if (!items()[i]) return;
    state.active = i;
    clearTimeout(textTimer);
    if (!$('#tickName').textContent) applyText(i); else textTimer = setTimeout(() => applyText(state.active), 80);
  }
  function applyText(i) {
    const p = items()[i]; if (!p) return;
    swapText($('#tickName'), p.name);
    swapText($('#tickMeta'), `${typeStr(p)} • ${p.tag}`);
    swapText($('#mIndex'), pad2(i + 1) + '.');
    swapText($('#mName'), p.name);
    swapText($('#mType'), typeStr(p));
    swapText($('#mTag'), p.tag);
    const logo = LOGOS[p.client];
    el.badgeImg.style.opacity = 0; el.badgeText.style.opacity = 0;
    setTimeout(() => {
      if (logo) { el.badgeImg.src = `assets/icons/clients/${logo}.svg`; el.badgeImg.style.opacity = 1; el.badgeText.textContent = ''; }
      else { el.badgeText.textContent = p.client; el.badgeText.style.opacity = 1; el.badgeImg.removeAttribute('src'); }
    }, 160);
  }

  const views = { slider: new SliderView($('#v-slider')), grid: new GridView($('#v-grid')), list: new ListView($('#v-list')) };
  let prevView = null, prevTimer = 0;

  function setView(v, instant) {
    if (v === state.view && !instant) return;
    const from = views[state.view];
    if (!instant) T.start(state.view === 'grid' ? V.cw : V.sw, state.view === 'grid' ? V.ch : V.sh);
    state.view = v;
    landing.classList.remove('view-slider', 'view-grid', 'view-list', 'chrome-slider', 'chrome-grid', 'chrome-list');
    landing.classList.add('view-' + v, 'chrome-' + v);
    views[v].centerOn(state.active);
    prevView = from === views[v] ? null : from; clearTimeout(prevTimer);
    prevTimer = setTimeout(() => { const pv = prevView; prevView = null; if (pv && pv !== views[state.view]) pv.clear(); }, 900);
    $$('#viewToggle button').forEach(b => b.classList.toggle('is-active', b.dataset.view === v));
    placeToggleCaret(); dirty = true;
  }

  function placeToggleCaret() {
    const b = $('#viewToggle .is-active'); if (!b) return;
    $('#toggleCaret').style.transform = `translateX(${b.offsetLeft + b.offsetWidth / 2 - 8}px)`;
  }
  function placeNavCaret() {
    const a = $('.nav-filters a.is-current'); if (!a) return;
    $('#navCaret').style.transform = `translateY(${a.offsetTop}px)`;
  }

  function setFilter(f) {
    const cur = items()[state.active];
    state.filter = f;
    state.list = f === 'all' ? D.projects.slice() : D.projects.filter(p => p.type === f);
    const keep = state.list.indexOf(cur);
    state.active = keep >= 0 ? keep : 0;
    $$('.nav-filters a').forEach(a => a.classList.toggle('is-current', a.dataset.filter === f));
    Object.values(views).forEach(v => v.clear());
    views[state.view].centerOn(state.active);
    $('#tickName').dataset.next = ''; setActive(state.active);
    placeNavCaret(); dirty = true;
  }

  /* ------------------------------------------------------------------
   * Sound (tiny tick on every snap) + fisheye
   * ---------------------------------------------------------------- */
  const SOUND_URL = 'assets/shutterclick.wav';
  const audio = {
    ctx: null, buffer: null, lastPlay: 0, loading: false,
    unlock() {
      if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {} }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      this.load();
    },
    // fetch + decode the file once; every play reuses the decoded buffer
    load() {
      if (!this.ctx || this.buffer || this.loading) return;
      this.loading = true;
      fetch(SOUND_URL)
        .then(r => r.arrayBuffer())
        .then(data => this.ctx.decodeAudioData(data))
        .then(buf => { this.buffer = buf; })
        .catch(err => { console.warn('Sound failed to load:', err); this.loading = false; });
    },
    ready() { return state.sound && this.ctx && this.ctx.state === 'running' && this.buffer; },
    // one-shot: a fresh source node per play, so plays can overlap
    play(t, rate, gain) {
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = this.buffer; src.playbackRate.value = rate; g.gain.value = gain;
      src.connect(g).connect(this.ctx.destination); src.start(t);
    },
    // scroll / drag sound (20 ms safety throttle)
    tick() {
      if (!this.ready()) return;
      const t = this.ctx.currentTime;
      if (t - this.lastPlay < .02) return;
      this.lastPlay = t; this.play(t, 1, .6);
    },
    // heavier two-part shutter: low + soft, then normal + louder 90 ms later
    shutter() {
      if (!this.ready()) return;
      const t = this.ctx.currentTime;
      this.lastPlay = t;
      this.play(t, .62, .5); this.play(t + .09, 1, .75);
    }
  };
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  function setLabel(btn, text) { $$('[data-label]', btn).forEach(s => (s.textContent = text)); }
  function toggleSound() {
    state.sound = !state.sound; audio.unlock();
    const txt = `sound:[${state.sound ? 'on' : 'off'}]`;
    const b = $('#sound'); b.setAttribute('aria-pressed', state.sound); setLabel(b, txt);
    const d = $('#dSound'); d.setAttribute('aria-pressed', state.sound); d.textContent = txt;
  }
  $('#sound').addEventListener('click', toggleSound);
  $('#dSound').addEventListener('click', toggleSound);

  // Fisheye: an SVG feDisplacementMap bulges the middle outward and squeezes the edges.
  const lens = {
    built: false,
    f: $('#lensFilter'), img: $('#lensMap'), disp: $('#lensDisp'), S: 0,
    build() {
      const w = V.w, h = V.h, k = 4, cw = Math.ceil(w / k), ch = Math.ceil(h / k);
      const a = .36, R = Math.hypot(w, h) / 2, S = a * R * .3849 * 2;
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const x = c.getContext('2d'), im = x.createImageData(cw, ch), d = im.data;
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
        const px = (i + .5) * k - w / 2, py = (j + .5) * k - h / 2, r = Math.hypot(px, py) / R;
        const f = -a * (1 - r * r), o = (j * cw + i) * 4;      // source sits closer to the centre => magnified middle
        d[o] = clamp(127.5 + px * f / S * 255, 0, 255); d[o + 1] = clamp(127.5 + py * f / S * 255, 0, 255); d[o + 2] = 128; d[o + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      [this.f, this.img].forEach(e => { e.setAttribute('width', w); e.setAttribute('height', h); });
      this.img.setAttribute('href', c.toDataURL('image/png'));
      this.S = S; this.built = true;
    },
    apply(amount) {
      if (amount > .001 && !this.built) this.build();
      this.disp.setAttribute('scale', (this.S * amount).toFixed(1));
      const f = amount > .001 ? 'url(#lensFilter)' : '';
      Object.values(views).forEach(v => { if (v.el.style.filter !== f) v.el.style.filter = f; });
    }
  };
  $('#fisheye').addEventListener('click', e => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', on); state.lensTarget = on ? 1 : 0;
    setLabel(e.currentTarget, `fisheye:[${on ? 'on' : 'off'}]`); dirty = true;
  });

  /* ------------------------------------------------------------------
   * Custom cursor
   * ---------------------------------------------------------------- */
  const cursor = (() => {
    const c = $('#cursor'), hint = $('#cursorHint'), fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
    let mode = 'open', lightOn = false;
    const api = {
      light(on) { lightOn = on; c.classList.toggle('on-light', on); },
      mode(m, text) { mode = m; c.dataset.mode = m; if (text) hint.textContent = text; else if (m !== 'point') hint.textContent = 'grab to drag'; },
    };
    if (!fine) return api;
    document.body.classList.add('has-cursor');
    c.dataset.mode = 'open';
    let lt = null;
    addEventListener('pointermove', e => {
      c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; c.classList.add('is-on');
      if (landing.classList.contains('is-grabbing')) { lt = null; return; }
      if (e.target === lt) return; lt = e.target;
      const over = e.target.closest && e.target.closest('a,button:not(:disabled),[data-tap]');
      if (e.target.closest && e.target.closest('.detail')) api.mode('open', 'ESC to close');
      else if (over) api.mode('point', 'pinch to click'); else api.mode('open');
      c.classList.toggle('on-light', lightOn && !!(e.target.closest && e.target.closest('.detail')));
    });
    document.addEventListener('pointerleave', () => c.classList.remove('is-on'));
    return api;
  })();

  /* ------------------------------------------------------------------
   * Project detail (stills strip / motion player)
   * ---------------------------------------------------------------- */
  const detail = $('#detail'), about = $('#about');
  let openSlug = null, clock = 0, openTimer = 0, hideTimer = 0;

  function openProject(i, tile) {
    const p = items()[i]; if (!p) return;
    audio.shutter();
    location.hash = '#/project/' + encodeURIComponent(p.slug);
  }

  
  const dStrip = $('#dStrip'), dInner = $('#dInner'), dMarker = $('#dMarker'), dCur = $('#dCur');
  let figs = [], nextLock = 0, zoomUntil = 0, zoomOutTimer = 0, zoomedFigure = null;

  function mk(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // Horizontal photo slider of the project page: free scroll, rubber band at both ends,
  // and pushing past the end ("next project") opens the next project.
  const OVER = 160;
  class StripPan extends Pan {
    constructor(el) { super(el, { axes: 'x', step: () => [Math.min(V.w * .233, 446) + 1, 1], onTap: t => stripTap(t) }); this.block = 0; }
    max() { return sc.max; }
    wheel(e) {
      e.preventDefault();
      const now = performance.now(), max = this.max();
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : 1) * 1.2;
      this.vx = 0; this.lastWheel = now; dirty = true;
      if (d > 0 && this.x < max && this.x + d >= max) { this.x = max; this.block = now + 450; return; }   // arrive at the end first
      if (d > 0 && this.x >= max - .5) {
        if (now < this.block) { this.block = Math.max(this.block, now + 200); return; }                  // swallow the tail of the flick
        this.x += d;
        if (this.x - max > OVER) { this.x = max; this.block = now + 1200; goNext(); }
        return;
      }
      this.x = Math.max(0, this.x + d);
    }
    up(e, cancelled) {
      const d = this.drag; super.up(e, cancelled);
      if (d && !cancelled && this.x - this.max() > 120) { this.x = this.max(); goNext(); }
    }
    update(dt) {
      if (this.drag) return;
      const max = this.max(), idle = performance.now() - this.lastWheel > (this.x > max ? 550 : 150);   // hold the stretch a bit longer past the end
      if (Math.abs(this.vx) > 1) {
        const was = this.x; this.x += this.vx * dt; this.vx *= Math.exp(-dt * 3.2); dirty = true;
        if (was <= max && this.x > max) { this.x = max; this.vx = 0; } else if (was >= 0 && this.x < 0) { this.x = 0; this.vx = 0; }
      } else this.vx = 0;
      if (idle) {
        if (this.x > max || this.x < 0) { // spring back from the rubber band
          const t = this.x > max ? max : 0;
          this.x += (t - this.x) * (1 - Math.exp(-dt * 10));
          if (Math.abs(t - this.x) < .3) this.x = t;
          dirty = true;
        } else if (Math.abs(this.vx) < 260) { // stick each frame at a project-sized step
          const step = this.step()[0];
          const target = clamp(Math.round(this.x / step) * step, 0, max);
          const diff = target - this.x;
          if (Math.abs(diff) > .15) { this.x += diff * (1 - Math.exp(-dt * 9)); dirty = true; }
          else if (diff !== 0) { this.x = target; dirty = true; }
        }
      }
    }
  }
  const sc = { max: 0, lefts: [], cur: '' };   // cached layout numbers: no layout reads inside the frame loop
  function measure() {
    sc.max = Math.max(0, dInner.offsetWidth - dStrip.clientWidth);
    sc.lefts = figs.map(f => f.offsetLeft);
  }
  const strip = new StripPan(dStrip);
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { measure(); dirty = true; }); ro.observe(dInner); ro.observe(dStrip); }

  function stripTap(t) {
    const e = t.closest && t.closest('.end-panel'); if (!e) return;
    if (e.classList.contains('is-final')) { if (D.end && D.end.href) location.href = D.end.href; } else goNext();
  }

  function goNext() {
    const now = performance.now(); if (now < nextLock || !openSlug) return;
    const i = state.list.findIndex(p => p.slug === openSlug);
    if (i < 0 || i >= state.list.length - 1) return;           // last project: nothing after it
    nextLock = now + 1200; audio.shutter();
    history.replaceState(null, '', '#/project/' + encodeURIComponent(state.list[i + 1].slug)); route();
  }

  function renderStrip() {
    const max = strip.max(), x = strip.x;
    const dx = x < 0 ? x * .35 : x > max ? max + (x - max) * .35 : x;      // rubber band
    dInner.style.transform = `translate3d(${-dx}px,0,0)`;
    dMarker.style.transform = `translateX(${(max > 0 ? clamp(dx / max, 0, 1) : 1) * (V.w - 16)}px)`;
    let c = 0; for (const l of sc.lefts) if (l - dx < V.w / 2) c++;
    const t = pad2(Math.max(1, c)); if (t !== sc.cur) { dCur.textContent = t; sc.cur = t; }
  }

  function buildDetail(p) {
    const list = state.list, idx = list.indexOf(p), last = idx === list.length - 1;
    detail.classList.toggle('is-motion', p.type === 'motion');
    cursor.light(p.type !== 'motion');
    $('#dTitle').textContent = p.name; $('#dClient').textContent = p.client;
    clearInterval(clock); dInner.innerHTML = ''; figs = [];

    if (p.type === 'stills') {
      const ratio = 2 / 3;                       // every photo gets the same frame
      const n = (p.images && p.images.length) || +p.count || 8;
      for (let k = 0; k < n; k++) {
        const fig = mk('figure'); fig.style.animationDelay = (.2 + k * .06) + 's';
        const img = new Image(); img.alt = ''; img.draggable = false; img.decoding = 'async';
        fig.style.aspectRatio = ratio; fig.appendChild(img); dInner.appendChild(fig); figs.push(fig);
        if (p.images && p.images[k]) { img.src = thumb(p.images[k], 1200); img.dataset.full = thumb(p.images[k], 2400); }
        else setTimeout(() => { if (openSlug === p.slug) img.src = makeArt(p, k, Math.round(640 * ratio), 640); }, 120 + k * 60);
      }
    } else {
      const fig = mk('figure', 'video-fig'), stage = mk('div', 'video-stage');
      fig.style.animationDelay = '.2s';
      if (p.video) {
        stage.innerHTML = `<video src="${p.video}" poster="${coverOf(p)}" controls autoplay muted loop playsinline></video>`;
      } else {
        const total = p.count;
        stage.innerHTML = `<div class="video-ph"><div class="bg" style="background:linear-gradient(135deg,hsl(${p.hue},65%,45%),hsl(${(p.hue + 60) % 360},60%,16%) 60%,hsl(${(p.hue + 120) % 360},55%,28%))"></div><div class="grain"></div>
          <div class="row"><span>placeholder — set <em>video</em> in js/data.js</span><span class="tc">00:00 / ${total}</span></div><div class="play"></div><div class="row"><span>${p.name}</span><span>${p.tag}</span></div></div>`;
        const tc = $('.tc', stage), [m, s] = String(total).split(':').map(Number), len = m * 60 + s; let t = 0;
        clock = setInterval(() => { t = (t + 1) % (len + 1); tc.textContent = `${pad2(Math.floor(t / 60))}:${pad2(t % 60)} / ${total}`; }, 1000);
      }
      fig.appendChild(stage); dInner.appendChild(fig); figs.push(fig);
    }

    // end of the strip: "next project", or your own message on the last project
    const end = mk('div', 'end-panel' + (last ? ' is-final' : ''));
    if (last) {
      const E = D.end || {};
      end.append(mk('p', 'e-label', E.label || 'the end'), mk('p', 'e-title', E.title || 'thank you'), mk('p', 'e-sub', E.sub || ''));
      if (E.href) end.querySelector('.e-title').dataset.tap = '1';
    } else {
      const nx = list[idx + 1], t = mk('p', 'e-title', nx.name); t.dataset.tap = '1';
      end.append(mk('p', 'e-label', 'next project'), t, mk('p', 'e-sub', 'client: ' + nx.client));
    }
    dInner.appendChild(end);

    $('#dTot').textContent = pad2(figs.length); measure();
    strip.x = 0; strip.vx = 0; strip.block = 0; snd.view = null; dirty = true;
  }

  function openDetail(slug) {
    const p = D.projects.find(x => x.slug === slug);
    if (!p) { location.hash = '#/'; return; }
    if (!state.list.includes(p)) setFilter('all');
    const wasOpen = !!openSlug;
    openSlug = slug; buildDetail(p);
    about.classList.remove('is-open');
    detail.setAttribute('aria-hidden', 'false');
    if (wasOpen) return;
    // landing fades out to black, then the project page fades in
    landing.classList.add('is-leaving');
    clearTimeout(hideTimer); hideTimer = setTimeout(() => { if (openSlug) landing.style.visibility = 'hidden'; }, 1100);
    clearTimeout(openTimer);
    openTimer = setTimeout(() => detail.classList.add('is-open'), 480);
  }

  function closeAll() {
    if (openSlug) {
      const i = items().findIndex(p => p.slug === openSlug);
      if (i >= 0) { state.active = i; views[state.view].centerOn(i); setActive(i); }
      openSlug = null; clearInterval(clock);
    }
    clearTimeout(openTimer); clearTimeout(hideTimer); landing.style.visibility = '';
    cursor.light(false); detail.classList.remove('is-zoom'); $('#dZoom').textContent = 'zoom:[off]';
    landing.classList.remove('is-leaving');
    detail.classList.remove('is-open'); detail.setAttribute('aria-hidden', 'true');
    about.classList.remove('is-open'); about.setAttribute('aria-hidden', 'true');
    $('#navAbout').classList.remove('is-current');
    dirty = true;
  }

  function step(dir) {
    const list = state.list, i = list.findIndex(p => p.slug === openSlug);
    const p = list[mod(i + dir, list.length)];
    history.replaceState(null, '', '#/project/' + encodeURIComponent(p.slug)); route();
  }

  function route() {
    const h = location.hash;
    if (h.startsWith('#/project/')) openDetail(decodeURIComponent(h.slice(10)));
    else if (h === '#/about') { about.classList.add('is-open'); about.setAttribute('aria-hidden', 'false'); $('#navAbout').classList.add('is-current'); }
    else closeAll();
  }

  $('#dZoom').addEventListener('click', e => {
    const on = !detail.classList.contains('is-zoom');
    clearTimeout(zoomOutTimer);
    detail.classList.remove('is-zooming-out');
    if (on && figs.length) {
      const center = strip.x + dStrip.clientWidth / 2;
      const focused = figs.reduce((best, f) => Math.abs(f.offsetLeft + f.offsetWidth / 2 - center) < Math.abs(best.offsetLeft + best.offsetWidth / 2 - center) ? f : best, figs[0]);
      zoomedFigure = focused;
      [...dInner.children].forEach(node => {
        node.classList.remove('zoom-before', 'zoom-after', 'is-focused');
        if (node === focused) return;
        node.classList.add((node.offsetLeft + node.offsetWidth / 2) < (focused.offsetLeft + focused.offsetWidth / 2) ? 'zoom-before' : 'zoom-after');
      });
      const startLeft = focused.offsetLeft;
      const startTop = focused.offsetTop;
      const startWidth = focused.offsetWidth;
      const startHeight = focused.offsetHeight;
      const image = $('img', focused);
      if (image && image.dataset.full && image.src !== image.dataset.full) {   // sharper copy only while zoomed
        const big = new Image(); big.decoding = 'async'; big.onload = () => { if (zoomedFigure === focused) image.src = big.src; }; big.src = image.dataset.full;
      }
      const ratio = image && image.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 2 / 3;
      const targetWidth = Math.min(V.w, V.h * ratio);
      const targetHeight = Math.min(V.h, V.w / ratio);
      focused._zoomStart = { left: startLeft, width: startWidth, height: startHeight };
      detail.classList.add('is-zoom');
      focused.style.setProperty('--focus-left', `${startLeft}px`);
      focused.style.setProperty('--focus-top', `${startTop}px`);
      focused.style.setProperty('--focus-width', `${startWidth}px`);
      focused.style.setProperty('--focus-height', `${startHeight}px`);
      focused.classList.add('is-focused');
      // Keep the selected frame stable when the zoom state is removed.
      focused.style.animation = 'none';
      focused.style.opacity = '1';
      focused.style.transform = 'none';
      requestAnimationFrame(() => {
        focused.style.setProperty('--focus-left', `${strip.x + (V.w - targetWidth) / 2}px`);
        focused.style.setProperty('--focus-top', `${(V.h - targetHeight) / 2 - dStrip.offsetTop}px`);
        focused.style.setProperty('--focus-width', `${targetWidth}px`);
        focused.style.setProperty('--focus-height', `${targetHeight}px`);
      });
    } else if (zoomedFigure) {
      const focused = zoomedFigure;
      detail.classList.remove('is-zoom'); detail.classList.add('is-zooming-out');
      const start = focused._zoomStart || { left: focused.offsetLeft, width: focused.offsetWidth, height: focused.offsetHeight };
      focused.style.setProperty('--focus-left', `${start.left}px`);
      focused.style.setProperty('--focus-top', '0px');
      focused.style.setProperty('--focus-width', `${start.width}px`);
      focused.style.setProperty('--focus-height', `${start.height}px`);
      zoomOutTimer = setTimeout(() => {
        detail.classList.remove('is-zooming-out');
        [...dInner.children].forEach(node => node.classList.remove('zoom-before', 'zoom-after', 'is-focused'));
        ['--focus-left', '--focus-top', '--focus-width', '--focus-height'].forEach(prop => focused.style.removeProperty(prop));
        zoomedFigure = null;
      }, 800);
    }
    if (on) detail.classList.add('is-zoom');
    e.currentTarget.textContent = `zoom:[${on ? 'on' : 'off'}]`; zoomUntil = performance.now() + 900;
  });
  $('#aClose').addEventListener('click', () => { location.hash = '#/'; });
  addEventListener('hashchange', route);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && (openSlug || about.classList.contains('is-open'))) location.hash = '#/';
    else if (openSlug && e.key === 'ArrowRight') step(1);
    else if (openSlug && e.key === 'ArrowLeft') step(-1);
    else if (!openSlug && !about.classList.contains('is-open')) {
      const v = views[state.view], [sx, sy] = v.pan.step();
      if (state.view === 'slider' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { v.pan.x = Math.round(v.pan.x / sx) * sx + (e.key === 'ArrowRight' ? sx : -sx); dirty = true; }
      if (state.view === 'list' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { v.pan.y = Math.round(v.pan.y / sy) * sy + (e.key === 'ArrowDown' ? sy : -sy); dirty = true; }
    }
  });

  /* ------------------------------------------------------------------
   * Wiring: nav, toggle, menu, static text
   * ---------------------------------------------------------------- */
  $('#tagline').innerHTML = D.tagline.join('<br>');
  $('#aboutLead').textContent = D.about;
  $('#aboutClients').innerHTML = D.clients.map(c => `<li>${c}</li>`).join('');
  $('#aboutMail').textContent = D.email; $('#aboutMail').href = 'mailto:' + D.email;

  $$('#viewToggle button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
  $$('[data-filter]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); setFilter(a.dataset.filter);
    document.body.classList.remove('menu-open'); $('#mobileMenu').classList.remove('is-open'); $('#menuBtn').textContent = 'menu';
    if (location.hash) location.hash = '#/';
  }));
  $('#menuBtn').addEventListener('click', () => {
    const open = $('#mobileMenu').classList.toggle('is-open'); $('#menuBtn').textContent = open ? 'close' : 'menu';
  });
  $$('#mobileMenu a[href^="#/"], #mobileMenu a[href^="mailto"]').forEach(a => a.addEventListener('click', () => { $('#mobileMenu').classList.remove('is-open'); $('#menuBtn').textContent = 'menu'; }));

  /* ------------------------------------------------------------------
   * Main loop
   * ---------------------------------------------------------------- */
  let last = performance.now();
  const SOUND_STEP = 100;                       // px of movement per tick sound
  const snd = { view: null, x: 0, y: 0, acc: 0 };
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const cur = views[state.view];
    cur.pan.update(dt);
    if (openSlug) strip.update(dt);
    if (now < zoomUntil) dirty = true;
    if (T.tick(now)) dirty = true;
    // distance counter: one tick per SOUND_STEP px moved (wheel, drag and inertia all count)
    const mv = openSlug ? strip : cur.pan, key = openSlug ? 'detail' : state.view;
    if (snd.view === key) {
      snd.acc += Math.min(200, Math.abs(mv.x - snd.x) + Math.abs(mv.y - snd.y));
      while (snd.acc >= SOUND_STEP) { snd.acc -= SOUND_STEP; audio.tick(); }
    } else snd.acc = 0;
    snd.view = key; snd.x = mv.x; snd.y = mv.y;
    if (Math.abs(state.lens - state.lensTarget) > .001) {
      state.lens += (state.lensTarget - state.lens) * (1 - Math.exp(-dt * 6)); dirty = true;
      landing.style.setProperty('--lens-amount', state.lens.toFixed(3)); lens.apply(state.lens);
    } else if (state.lens !== state.lensTarget) { state.lens = state.lensTarget; landing.style.setProperty('--lens-amount', state.lens); lens.apply(state.lens); dirty = true; }
    if (dirty) {
      dirty = false;
      if (openSlug) renderStrip();
      else { cur.render(); if (prevView) prevView.render(); const a = cur.activeIndex(); if (a !== state.active) setActive(a); }
    }
    requestAnimationFrame(frame);
  }

  let resizeTimer = 0;
  addEventListener('resize', () => {
    metrics(); Object.values(views).forEach(v => v.nodes.forEach(n => (n._w = 0))); dirty = true;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (lens.built) lens.build(); measure(); }, 150);
  });
  document.fonts && document.fonts.ready.then(() => { placeToggleCaret(); placeNavCaret(); });

  metrics();
  setFilter('all');
  setView('slider', true);
  setActive(0);
  route();
  // Preload the first images before inviting the visitor in.
  const entry = $('#entryScreen');
  const initialImages = D.projects.slice(0, 6).map(p => (p.images && p.images[0]) || coverOf(p)).filter(Boolean);
  let loaded = 0;
  const startedAt = performance.now();
  const updateEntryProgress = () => {
    const target = initialImages.length ? loaded / initialImages.length : 1;
    const timeProgress = clamp((performance.now() - startedAt) / 1100, 0, 1);
    const shown = Math.min(target, timeProgress);
    const pct = Math.round(shown * 100);
    $('#loadPercent').textContent = `${pct}%`;
    $('#loadTrack').style.setProperty('--progress', `${pct}%`);
    if (pct === 100) {
      const actions = $('#entryActions');
      entry.classList.add('is-loaded'); actions.setAttribute('aria-hidden', 'false');
      $('#enterSound').disabled = false; $('#enterMuted').disabled = false;
    }
    if (pct < 100) requestAnimationFrame(updateEntryProgress);
  };
  updateEntryProgress();
  initialImages.forEach(src => { const img = warm(src); if (img.complete) loaded++; else img.addEventListener('load', () => loaded++, { once: true }), img.addEventListener('error', () => loaded++, { once: true }); });
  setTimeout(() => D.projects.slice(6).forEach(p => warm(coverOf(p))), 400);   // the rest load quietly in the background
  const enter = withSound => {
    state.sound = withSound;
    const label = `sound:[${withSound ? 'on' : 'off'}]`;
    $('#sound').setAttribute('aria-pressed', withSound); setLabel($('#sound'), label);
    $('#dSound').setAttribute('aria-pressed', withSound); $('#dSound').textContent = label;
    if (withSound) audio.unlock();
    entry.classList.add('is-gone');
  };
  $('#enterSound').addEventListener('click', () => enter(true));
  $('#enterMuted').addEventListener('click', () => enter(false));
  requestAnimationFrame(t => { last = t; frame(t); setTimeout(() => landing.classList.add('is-ready'), 60); });
})();