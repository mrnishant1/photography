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
  const coverOf = p => (p.images && p.images[0]) || makeArt(p, 0, 360, 540);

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
      this.vx = this.vy = 0;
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
      this.vx = this.vy = 0; this.lastWheel = performance.now(); dirty = true;
    }
    update(dt) {
      if (this.drag) return;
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

  class BaseView {
    constructor(el, opts) {
      this.el = el; this.nodes = new Map();
      this.pan = new Pan(el, { ...opts, onTap: t => this.tap(t) });
    }
    tap(target) {
      const t = target.closest && target.closest('.tile');
      if (t) openProject(+t.dataset.i, t);
    }
    tile(key, idx) {
      let n = this.nodes.get(key);
      if (!n) {
        n = document.createElement('div'); n.className = 'tile';
        const img = new Image(); img.alt = ''; img.draggable = false; img.src = coverOf(items()[idx]);
        n.appendChild(img); n.dataset.i = idx; n._f = ''; n._w = 0;
        this.el.appendChild(n); this.nodes.set(key, n);
      }
      return n;
    }
    place(n, w, h, tx, ty, s, gray, bright) {
      if (n._w !== w || n._h !== h) { n.style.width = w + 'px'; n.style.height = h + 'px'; n._w = w; n._h = h; }
      n.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
      const f = `grayscale(${gray.toFixed(2)}) brightness(${bright.toFixed(2)})`;
      if (f !== n._f) { n.style.filter = f; n._f = f; }
    }
    sweep(seen) { for (const [k, n] of this.nodes) if (!seen.has(k)) { n.remove(); this.nodes.delete(k); } }
    clear() { this.nodes.forEach(n => n.remove()); this.nodes.clear(); }
  }

  // Horizontal infinite slider
  class SliderView extends BaseView {
    constructor(el) { super(el, { axes: 'x', step: () => [V.sw, V.sh] }); }
    activeIndex() { return mod(Math.round(this.pan.x / V.sw), items().length); }
    centerOn(i) { this.pan.x = i * V.sw; this.pan.vx = 0; this.clear(); }
    render() {
      const n = items().length, W = V.sw, H = V.sh, x = this.pan.x, half = V.w / 2 + W, lens = state.lens;
      const seen = new Set();
      const s0 = Math.floor((x - half) / W), s1 = Math.ceil((x + half) / W);
      for (let s = s0; s <= s1; s++) {
        const d = s * W - x;
        const node = this.tile('s' + s, mod(s, n)); seen.add('s' + s);
        const c = clamp(1 - Math.abs(d) / W, 0, 1);
        const u = d / (V.w / 2);
        const sc = Math.max(.35, 1 - lens * .5 * u * u);
        const dx = d * (1 - lens * .22 * Math.abs(u));
        this.place(node, W, H, V.w / 2 + dx - W / 2, (V.h - H) / 2, sc, 1 - c, .72 + .28 * c);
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
      const seen = new Set(), lens = state.lens;
      const s0 = Math.floor((y - half) / H), s1 = Math.ceil((y + half) / H);
      for (let s = s0; s <= s1; s++) {
        const d = s * H - y;
        const node = this.tile('s' + s, mod(s, n)); seen.add('s' + s);
        const c = clamp(1 - Math.abs(d) / H, 0, 1);
        const u = d / (V.h / 2);
        const sc = Math.max(.4, 1 - lens * .4 * u * u);
        const dy = d * (1 - lens * .2 * Math.abs(u));
        this.place(node, W, H, (V.w - W) / 2, V.h / 2 + dy - H / 2, sc, 1 - c * .7, .5 + .5 * c);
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
      const { x, y } = this.pan, cw = V.cw, ch = V.ch, lens = state.lens;
      const c0 = Math.round(x / cw), r0 = Math.round(y / ch);
      const nc = Math.ceil(V.w / 2 / cw) + 1, nr = Math.ceil(V.h / 2 / ch) + 1;
      const seen = new Set();
      for (let c = c0 - nc; c <= c0 + nc; c++) for (let r = r0 - nr; r <= r0 + nr; r++) {
        const key = c + ',' + r, dx = c * cw - x, dy = r * ch - y;
        const node = this.tile(key, this.idx(c, r)); seen.add(key);
        const dist = Math.hypot(dx / cw, dy / ch), col = clamp(1 - dist, 0, 1);
        const u = Math.hypot(dx / (V.w / 2), dy / (V.h / 2));
        const sc = Math.max(.3, 1 - lens * .45 * u * u), pull = 1 - lens * .25 * u;
        this.place(node, cw, ch, V.w / 2 + dx * pull - cw / 2, V.h / 2 + dy * pull - ch / 2, sc, 1 - col, .4 + .6 * col);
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
    scale(tw, bx) { el.scale.style.setProperty('--tw', tw + 'px'); el.scale.style.setProperty('--bx', bx + 'px'); },
    edgeXY(tw, th, bx, by) {
      [el.eT, el.eB].forEach(e => { e.style.setProperty('--tw', tw + 'px'); e.style.setProperty('--bx', bx + 'px'); });
      [el.eL, el.eR].forEach(e => { e.style.setProperty('--th', th + 'px'); e.style.setProperty('--by', by + 'px'); });
    },
    edgeY(th, by) { [el.eL, el.eR].forEach(e => { e.style.setProperty('--th', th + 'px'); e.style.setProperty('--by', by + 'px'); }); }
  };
  const typeStr = p => `${p.type}[${p.count}]`;

  function setActive(i) {
    const p = items()[i]; if (!p) return;
    const first = state.active === i && !$('#tickName').textContent;
    state.active = i;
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
    state.view = v;
    landing.classList.remove('view-slider', 'view-grid', 'view-list', 'chrome-slider', 'chrome-grid', 'chrome-list');
    landing.classList.add('view-' + v, 'chrome-' + v);
    views[v].centerOn(state.active);
    prevView = from === views[v] ? null : from; clearTimeout(prevTimer); prevTimer = setTimeout(() => { prevView = null; }, 800);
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
  $('#sound').addEventListener('click', e => {
    state.sound = !state.sound; e.currentTarget.setAttribute('aria-pressed', state.sound);
    setLabel(e.currentTarget, `sound:[${state.sound ? 'on' : 'off'}]`); audio.unlock();
  });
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
    let mode = 'open';
    const api = {
      mode(m, text) { mode = m; c.dataset.mode = m; if (text) hint.textContent = text; else if (m !== 'point') hint.textContent = 'grab to drag'; },
    };
    if (!fine) return api;
    document.body.classList.add('has-cursor');
    c.dataset.mode = 'open';
    addEventListener('pointermove', e => {
      c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; c.classList.add('is-on');
      if (landing.classList.contains('is-grabbing')) return;
      const over = e.target.closest && e.target.closest('a,button:not(:disabled)');
      if (over) api.mode('point', 'pinch to click'); else api.mode('open');
      c.classList.toggle('on-light', !!(e.target.closest && e.target.closest('.detail:not(.is-motion)')));
    });
    document.addEventListener('pointerleave', () => c.classList.remove('is-on'));
    return api;
  })();

  /* ------------------------------------------------------------------
   * Project detail (stills strip / motion player)
   * ---------------------------------------------------------------- */
  const detail = $('#detail'), about = $('#about');
  let pendingRect = null, pendingSrc = '', openSlug = null, clock = 0;

  function openProject(i, tile) {
    const p = items()[i]; if (!p) return;
    const r = tile.getBoundingClientRect();
    pendingRect = r; pendingSrc = tile.querySelector('img').src;
    audio.shutter();
    location.hash = '#/project/' + encodeURIComponent(p.slug);
  }

  function detailList() { return state.list.some(p => p.slug === openSlug) ? state.list : D.projects; }

  function buildDetail(p) {
    const list = detailList(), idx = list.indexOf(p);
    detail.classList.toggle('is-motion', p.type === 'motion');
    $('#dIndex').textContent = pad2(idx + 1) + '.';
    $('#dTitle').textContent = p.name;
    $('#dInfo').innerHTML = `<span><b>client</b> ${p.client}</span><span><b>year</b> ${p.year}</span><span><b>${p.type}</b> ${p.count}</span><span><b>tag</b> ${p.tag}</span>`;
    $('#dCount').textContent = `${pad2(idx + 1)} / ${pad2(list.length)}`;
    const body = $('#dBody'); body.innerHTML = ''; clearInterval(clock);

    if (p.type === 'stills') {
      const strip = document.createElement('div'); strip.className = 'strip';
      const ratios = [2 / 3, 3 / 2, 4 / 5, 2 / 3, 1, 3 / 2, 4 / 5, 2 / 3];
      const n = (p.images && p.images.length) || +p.count || 8;
      for (let k = 0; k < n; k++) {
        const fig = document.createElement('figure'); fig.style.animationDelay = (.25 + k * .07) + 's';
        const img = new Image(); img.alt = ''; img.draggable = false;
        const ratio = ratios[(hash(p.slug) + k) % ratios.length];
        fig.style.aspectRatio = ratio; fig.appendChild(img); strip.appendChild(fig);
        if (p.images && p.images[k]) img.src = p.images[k];
        else setTimeout(() => { if (openSlug === p.slug) img.src = makeArt(p, k, Math.round(640 * ratio), 640); }, 120 + k * 60);
      }
      strip.addEventListener('wheel', e => { e.preventDefault(); strip.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY); }, { passive: false });
      let sd = null;
      strip.addEventListener('pointerdown', e => { sd = { x: e.clientX, l: strip.scrollLeft }; strip.setPointerCapture(e.pointerId); strip.classList.add('is-dragging'); });
      strip.addEventListener('pointermove', e => { if (sd) strip.scrollLeft = sd.l - (e.clientX - sd.x); });
      strip.addEventListener('pointerup', () => { sd = null; strip.classList.remove('is-dragging'); });
      body.appendChild(strip);
    } else {
      const stage = document.createElement('div'); stage.className = 'video-stage';
      if (p.video) {
        stage.innerHTML = `<video src="${p.video}" poster="${coverOf(p)}" controls autoplay muted loop playsinline></video>`;
      } else {
        const total = p.count;
        stage.innerHTML = `<div class="video-ph"><div class="bg" style="background:linear-gradient(135deg,hsl(${p.hue},65%,45%),hsl(${(p.hue + 60) % 360},60%,16%) 60%,hsl(${(p.hue + 120) % 360},55%,28%))"></div><div class="grain"></div>
          <div class="row"><span>placeholder — set <em>video</em> in js/data.js</span><span class="tc">00:00 / ${total}</span></div><div class="play"></div><div class="row"><span>${p.name}</span><span>${p.tag}</span></div></div>`;
        const tc = $('.tc', stage), [m, s] = String(total).split(':').map(Number), len = m * 60 + s; let t = 0;
        clock = setInterval(() => { t = (t + 1) % (len + 1); tc.textContent = `${pad2(Math.floor(t / 60))}:${pad2(t % 60)} / ${total}`; }, 1000);
      }
      body.appendChild(stage);
    }
  }

  function openDetail(slug) {
    const p = D.projects.find(x => x.slug === slug);
    if (!p) { location.hash = '#/'; return; }
    openSlug = slug; buildDetail(p);
    about.classList.remove('is-open');
    const rect = pendingRect, src = pendingSrc; pendingRect = null;
    if (rect) {
      const ov = document.createElement('div');
      Object.assign(ov.style, { position: 'fixed', zIndex: 60, overflow: 'hidden', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px', transition: 'left .9s var(--ease-sheet), top .9s var(--ease-sheet), width .9s var(--ease-sheet), height .9s var(--ease-sheet), opacity .45s' });
      ov.innerHTML = `<img src="${src}" style="width:100%;height:100%;object-fit:cover;display:block">`;
      document.body.appendChild(ov); void ov.offsetWidth;
      Object.assign(ov.style, { left: 0, top: 0, width: '100vw', height: '100vh' });
      setTimeout(() => detail.classList.add('is-open'), 600);
      setTimeout(() => { ov.style.opacity = 0; }, 950);
      setTimeout(() => ov.remove(), 1500);
    } else detail.classList.add('is-open');
    detail.setAttribute('aria-hidden', 'false');
  }

  function closeAll() {
    if (openSlug) {
      const i = items().findIndex(p => p.slug === openSlug);
      if (i >= 0) { state.active = i; views[state.view].centerOn(i); setActive(i); }
      openSlug = null; clearInterval(clock);
    }
    detail.classList.remove('is-open'); detail.setAttribute('aria-hidden', 'true');
    about.classList.remove('is-open'); about.setAttribute('aria-hidden', 'true');
    $('#navAbout').classList.remove('is-current');
    dirty = true;
  }

  function step(dir) {
    const list = detailList(), i = list.findIndex(p => p.slug === openSlug);
    const p = list[mod(i + dir, list.length)];
    history.replaceState(null, '', '#/project/' + encodeURIComponent(p.slug)); route();
  }

  function route() {
    const h = location.hash;
    if (h.startsWith('#/project/')) openDetail(decodeURIComponent(h.slice(10)));
    else if (h === '#/about') { about.classList.add('is-open'); about.setAttribute('aria-hidden', 'false'); $('#navAbout').classList.add('is-current'); }
    else closeAll();
  }

  $('#dClose').addEventListener('click', () => { location.hash = '#/'; });
  $('#aClose').addEventListener('click', () => { location.hash = '#/'; });
  $('#dPrev').addEventListener('click', () => step(-1));
  $('#dNext').addEventListener('click', () => step(1));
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
    // distance counter: one tick per SOUND_STEP px moved (wheel, drag and inertia all count)
    if (snd.view === state.view) {
      snd.acc += Math.min(200, Math.abs(cur.pan.x - snd.x) + Math.abs(cur.pan.y - snd.y));
      while (snd.acc >= SOUND_STEP) { snd.acc -= SOUND_STEP; audio.tick(); }
    } else snd.acc = 0;
    snd.view = state.view; snd.x = cur.pan.x; snd.y = cur.pan.y;
    if (Math.abs(state.lens - state.lensTarget) > .001) {
      state.lens += (state.lensTarget - state.lens) * (1 - Math.exp(-dt * 6)); dirty = true;
      landing.style.setProperty('--lens-amount', state.lens.toFixed(3));
    } else if (state.lens !== state.lensTarget) { state.lens = state.lensTarget; landing.style.setProperty('--lens-amount', state.lens); dirty = true; }
    if (dirty) {
      dirty = false;
      cur.render(); if (prevView) prevView.render();
      const a = cur.activeIndex(); if (a !== state.active) setActive(a);
    }
    requestAnimationFrame(frame);
  }

  addEventListener('resize', () => { metrics(); Object.values(views).forEach(v => v.nodes.forEach(n => (n._w = 0))); views[state.view].centerOn(state.active); });
  document.fonts && document.fonts.ready.then(() => { placeToggleCaret(); placeNavCaret(); });

  metrics();
  setFilter('all');
  setView('slider', true);
  setActive(0);
  route();
  requestAnimationFrame(t => { last = t; frame(t); setTimeout(() => landing.classList.add('is-ready'), 60); });
})();