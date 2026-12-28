// Every panel is drawn from its project's own data (data/*.json, built by tools/build-data.py).
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const load = n => fetch(`data/${n}.json${new URL(import.meta.url).search}`).then(r => r.json());
const ease = t => 1 - (1 - t) ** 3;

function panel(id, data, { layout, draw, label }) {
  const c = document.getElementById(id), x = c.getContext('2d');
  const read = c.parentElement.querySelector('.read');
  let items = [], w = 0, h = 0, hot = null, t0 = 0;
  const paint = t => { x.clearRect(0, 0, w, h); draw(x, items, { w, h, t, hot }); };
  const rest = () => { read.textContent = read.dataset.rest; };
  function size() {
    const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    if (!r.width || !r.height) return;
    w = r.width; h = r.height;
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    x.setTransform(d, 0, 0, d, 0, 0);
    items = layout(data, w, h); hot = null; rest();
    if (t0 !== null && !calm) return;             // the entrance is still running and will repaint
    paint(1);
  }
  function enter(now) {
    t0 ||= now;
    const t = Math.min(1, (now - t0) / 1100);
    paint(t);
    if (t < 1) requestAnimationFrame(enter); else t0 = null;
  }
  // Point at anything to see what it is.
  function find(e) {
    const r = c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let best = null, bd = 14 ** 2;
    for (const i of items) {
      const dx = Math.max(0, Math.abs(px - i.x) - (i.w || 0) / 2), dy = Math.max(0, Math.abs(py - i.y) - (i.h || 0) / 2);
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  c.addEventListener('pointermove', e => {
    if (t0 !== null && !calm) return;
    const i = find(e);
    if (i === hot) return;
    hot = i; paint(1);
    if (!i) return rest();
    const [strong, more] = label(i.d);
    const b = document.createElement('b'), s = document.createElement('bdi');
    b.textContent = strong; s.textContent = more;
    read.replaceChildren(b, ' ', s);
  });
  c.addEventListener('pointerleave', () => { if (hot) { hot = null; paint(1); } rest(); });
  size();
  new ResizeObserver(size).observe(c);
  if (!calm) requestAnimationFrame(enter);
}

const dot = (x, px, py, r) => { x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };

/* Hungry: restaurants placed by latitude and longitude, nudged apart so they don't cover each other */
const TOWNS = [['Haifa', 32.794, 34.96, -1], ['Tel Aviv', 32.075, 34.77, -1], ['Jerusalem', 31.77, 35.21, 1], ['Eilat', 29.555, 34.95, -1]];
function map(data, w, h) {
  const lat = [29.5, 33.2], k = Math.min((h - 24) / (lat[1] - lat[0]), w / 1.75), r = Math.max(2.6, k / 46);
  const at = (la, lo) => [w * .56 + (lo - 35.0) * k * .85, 12 + (lat[1] - la) * k];
  const pts = data.map(d => { const [x, y] = at(d[1], d[2]); return { d, x, y, ox: x, oy: y, r: d[3] >= 8.5 ? r * 1.45 : r }; });
  for (let n = 0; n < 160; n++) {
    for (const p of pts) { p.x += (p.ox - p.x) * .03; p.y += (p.oy - p.y) * .03; }
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], min = a.r + b.r + .8;
      let dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
      if (l >= min) continue;
      if (l < .01) { dx = Math.cos(i * 2.4 + j); dy = Math.sin(i * 2.4 + j); l = 1; }
      const s = (min - Math.min(l, min)) / 2 / l;
      a.x -= dx * s; a.y -= dy * s; b.x += dx * s; b.y += dy * s;
    }
  }
  pts.towns = TOWNS.map(([n, la, lo, side]) => {     // beside the dots: -1 to the west, 1 to the east
    const [cx, y] = at(la, lo), near = pts.filter(p => Math.abs(p.y - y) < 12);
    return [n, side * Math.max(side * cx, ...near.map(p => side * p.x + p.r)) + side * 9, y, side < 0 ? 'right' : 'left'];
  });
  return pts;
}
function drawMap(x, pts, { t, hot }) {
  x.font = '500 14px Fredoka, Arial, sans-serif'; x.textBaseline = 'middle';
  x.fillStyle = '#5d5d58';
  for (const [n, px, py, align] of pts.towns) { x.textAlign = align; x.fillText(n, px, py); }
  pts.forEach((p, i) => {
    const q = ease(Math.max(0, Math.min(1, t * 1.7 - i / pts.length * .7)));
    x.fillStyle = p.r > pts.at(-1).r ? '#ff5a1f' : '#2b2b29';
    if (q > 0) dot(x, p.x, p.y, p.r * q);
  });
  if (hot) { x.fillStyle = '#ececea'; dot(x, hot.x, hot.y, hot.r + 6); x.fillStyle = '#ff5a1f'; dot(x, hot.x, hot.y, hot.r + 3.5); }
}

/* Needledrop: one dot per album, in rows by score */
function rows(data, w, h) {
  const count = Array(11).fill(0); data.forEach(d => count[d[0]]++);
  const left = 58, gap = 9, W = w - left;
  let p = 0, n = 1;                                  // same thickness for every score, so length shows the count
  for (let k = 2; k < 40; k++) {
    const fit = Math.min(W / Math.ceil(Math.max(...count) / k), (h - gap * 10) / 11 / k, 12);
    if (fit > p) { p = fit; n = k; }
  }
  const step = n * p + (h - 11 * n * p) / 10, top = Array.from({ length: 11 }, (_, s) => (10 - s) * step);
  const seen = Array(11).fill(0);
  const pts = data.map(d => { const i = seen[d[0]]++; return { d, x: left + (Math.floor(i / n) + .5) * p, y: top[d[0]] + (i % n + .5) * p }; });
  Object.assign(pts, { p, top, n });
  return pts;
}
function drawRows(x, pts, { t, hot, w }) {
  x.fillStyle = '#000'; x.textAlign = 'right'; x.textBaseline = 'middle';
  x.font = '900 24px Archivo, Arial, sans-serif';
  for (let s = 0; s <= 10; s++) x.fillText(s, 42, pts.top[s] + pts.n * pts.p / 2 + 1);
  const edge = 58 + ease(t) * w, r = pts.p * .4;
  for (const p of pts) if (p.x < edge) dot(x, p.x, p.y, r);
  if (hot) { x.fillStyle = '#fcf281'; dot(x, hot.x, hot.y, r + 6); x.fillStyle = '#000'; dot(x, hot.x, hot.y, r + 3.5); }
}

/* Old Games: each screenshot at 8 by 5 pixels */
function mosaic(data, w, h) {
  const gap = 3, n = data.length;
  let best = null;
  for (let cols = 5; cols < 40; cols++) {
    const r = Math.ceil(n / cols), px = Math.floor(Math.min((w - gap * (cols - 1)) / cols / 8, (h - gap * (r - 1)) / r / 5) * 2) / 2;
    if (!best || px > best.px) best = { cols, px };
  }
  const { cols, px } = best, tw = px * 8, th = px * 5;
  const gx = (w - cols * tw) / (cols - 1), r = Math.ceil(n / cols), gy = Math.min(gx * 1.6, (h - r * th) / (r - 1));
  const list = data.map((d, i) => ({ d, px, w: tw, h: th, x: i % cols * (tw + gx) + tw / 2, y: Math.floor(i / cols) * (th + gy) + th / 2, o: (i * 7919 % n) / n }));
  return list;
}
function drawTile(x, i, s = 1) {
  const c = i.d[2], q = i.px * s, x0 = i.x - q * 4, y0 = i.y - q * 2.5;
  if (c.length === 3) { x.fillStyle = '#' + c; return x.fillRect(x0, y0, q * 8, q * 5); }
  for (let k = 0; k < 40; k++) { x.fillStyle = '#' + c.substr(k * 3, 3); x.fillRect(x0 + k % 8 * q, y0 + (k >> 3) * q, q + .3, q + .3); }
}
function drawMosaic(x, items, { t, hot, w, h }) {
  for (const i of items) if (i.o <= t) drawTile(x, i);
  if (!hot) return;
  const s = 2.6, z = { ...hot, x: Math.max(hot.w * s / 2 + 4, Math.min(w - hot.w * s / 2 - 4, hot.x)), y: Math.max(hot.h * s / 2 + 4, Math.min(h - hot.h * s / 2 - 4, hot.y)) };
  x.fillStyle = '#ffd523'; x.fillRect(z.x - z.w * s / 2 - 4, z.y - z.h * s / 2 - 4, z.w * s + 8, z.h * s + 8);
  drawTile(x, z, s);
}

/* Monopol: the board's 38 squares, laid out as printed. 38 is the start, top right; play runs clockwise. */
function board(data, w, h) {
  const H = Math.min(h - 6, (w - 6) * 1.2), W = H / 1.2, X = (w - W) / 2, Y = (h - H) / 2, c = W * .2;
  return data.map(d => {
    const n = d[0], a = (W - c) / 9, b = (H - c * 2) / 9;
    const [x, y, bw, bh, side] = n === 38 ? [W - c, 0, c, c, 'r'] : n <= 9 ? [W - c, c + (n - 1) * b, c, b, 'r'] : n <= 18 ? [W - (n - 9) * a, H - c, a, c, 'b']
      : n === 19 ? [0, H - c, c, c, 'b'] : n <= 28 ? [0, H - c - (n - 19) * b, c, b, 'l'] : [(n - 29) * a, 0, a, c, 't'];
    return { d, side, x: X + x + bw / 2, y: Y + y + bh / 2, w: bw, h: bh };
  });
}
function drawBoard(x, items, { t, hot }) {
  const seen = ease(t) * 38, at = hot || items[Math.max(0, Math.ceil(seen) - 1)];
  x.lineWidth = 2.5; x.strokeStyle = '#202224'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const i of items) {
    if (i.d[0] > seen) continue;
    const l = i.x - i.w / 2, u = i.y - i.h / 2, big = i.d[0] === 38 || i.d[0] === 19, q = i.d[1] === 'הפתעה';
    x.fillStyle = '#fffdf2'; x.fillRect(l, u, i.w, i.h);
    x.fillStyle = '#' + i.d[3];                      // the company's band faces the middle of the board
    const s = big || q ? 1 : .42, up = i.side === 't' || i.side === 'b';
    if (up) x.fillRect(l, i.side === 't' ? u + i.h * (1 - s) : u, i.w, i.h * s); else x.fillRect(i.side === 'l' ? l + i.w * (1 - s) : l, u, i.w * s, i.h);
    x.strokeRect(l, u, i.w, i.h);
    if (q) { x.fillStyle = '#fff'; x.font = `900 ${Math.min(i.w, i.h) * .72}px Heebo, Arial, sans-serif`; x.fillText('?', i.x, i.y + 1); }
    x.fillStyle = '#202224';
    const r = Math.min(i.w, i.h) * .085, out = (i.side === 't' || i.side === 'l' ? -1 : 1) * (up ? i.h : i.w) * .21;
    for (let k = 0; k < i.d[4]; k++) { const o = (k - (i.d[4] - 1) / 2) * r * 2.6; up ? dot(x, i.x + o, i.y + out, r) : dot(x, i.x + out, i.y + o, r); }
  }
  const k = items[37].w / 76;                        // the pawn, on the square you point at
  x.save(); x.translate(at.x - 16 * k, at.y - 30 * k); x.scale(k, k);
  const p = new Path2D('M16 1a11 11 0 0 1 7 19.5c1 9 3 20 7 29 2 1 2 9 0 9H2c-2 0-2-8 0-9 4-9 6-20 7-29A11 11 0 0 1 16 1Z');
  x.fillStyle = '#fff'; x.lineWidth = 3.4; x.fill(p); x.stroke(p); x.restore();
}

/* Last song standing: the mergesort it runs on your picks. A line is a song, a column of positions is one round of merges. */
function songs(n = 32) {
  let seed = 41; const rank = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { seed = seed * 16807 % 2147483647; const j = seed % (i + 1); [rank[i], rank[j]] = [rank[j], rank[i]]; }
  const rounds = [rank];
  for (let size = 2; size <= n; size *= 2) { const last = rounds.at(-1), next = []; for (let i = 0; i < n; i += size) next.push(...last.slice(i, i + size).sort((a, b) => a - b)); rounds.push(next); }
  return rank.map((_, r) => ({ rank: r, at: rounds.map(o => o.indexOf(r)) })).reverse();      // best drawn last, on top
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const heat = q => `rgb(${q < .5 ? mix([255, 90, 54], [255, 185, 214], q * 2) : mix([255, 185, 214], [84, 100, 226], q * 2 - 1)})`;
function weave(data, w, h) {
  const n = data.length, p = h / n, right = 40, cols = data[0].at.length - 1, hold = .3, step = (w - right) / (cols + hold);
  const y = (d, u) => { const k = Math.min(cols, Math.floor(u)), f = Math.max(0, (u - k - hold) / (1 - hold)), s = f * f * (3 - 2 * f), a = d.at[k], b = d.at[Math.min(cols, k + 1)]; return (a + (b - a) * s + .5) * p; };
  const pts = data.flatMap(d => Array.from({ length: cols * 8 + 3 }, (_, i) => { const u = Math.min(cols + hold, i / 8); return { d, x: u * step, y: y(d, u) }; }));
  return Object.assign(pts, { lines: data, y, step, p, end: cols + hold });
}
function drawWeave(x, pts, { t, hot }) {
  const { lines, y, step, p, end } = pts, stop = ease(t) * end; x.lineCap = 'butt'; x.lineJoin = 'round';
  const line = (d, width, color) => { x.beginPath(); for (let u = 0; ; u = Math.min(stop, u + .04)) { x.lineTo(u * step, y(d, u)); if (u >= stop) break; } x.lineWidth = width; x.strokeStyle = color; x.stroke(); };
  for (const d of lines) { line(d, p * .92, '#2333c4'); line(d, p * .66, heat(d.rank / (lines.length - 1))); }
  if (hot) { line(hot.d, p * 1.5, '#2333c4'); line(hot.d, p * 1.05, '#fff'); }
  if (t < 1) return;
  x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = '900 20px Rubik, Arial, sans-serif';
  const r = hot ? hot.d.rank : 0; x.fillText(r + 1, end * step + 10, Math.max(10, Math.min(p * lines.length - 8, (r + .5) * p + 1)));
}

await document.fonts.ready;
load('hungry').then(d => panel('hungry', d, { layout: map, draw: drawMap, label: d => [String(d[3]), d[0]] }));
load('needledrop').then(d => panel('needledrop', d, { layout: rows, draw: drawRows, label: d => [String(d[0]), [d[1], d[2]].filter(Boolean).join(', ')] }));
load('oldgames').then(d => panel('oldgames', d, { layout: mosaic, draw: drawMosaic, label: d => [d[0], d[1]] }));
load('monopol').then(d => panel('monopol', d, { layout: board, draw: drawBoard, label: d => [`${d[0]}`, [d[1], d[2]].filter(Boolean).join(', ')] }));
panel('duel', songs(), { layout: weave, draw: drawWeave, label: d => [`Number ${d.rank + 1} of 32,`, `started in place ${d.at[0] + 1}`] });
