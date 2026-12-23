// 기후 데이터 생성: node scripts/build-climate.mjs <node_modules 경로> <kgcpy의 kmz_int_reshape.png>
// 원본: Rubel et al. (2017) 쾨펜-가이거 기후 구분, 파이썬 패키지 kgcpy 1.1.8에 포함 (BSD-3)
// 필요 패키지: pngjs topojson-server topojson-simplify topojson-client
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(resolve(process.argv[2], 'x.js'));
const { PNG } = require('pngjs');
const { topology } = require('topojson-server');
const { presimplify, simplify } = require('topojson-simplify');
const { feature } = require('topojson-client');

const CODES = ('_ Af Am As Aw BSh BSk BWh BWk Cfa Cfb Cfc Csa Csb Csc Cwa Cwb Cwc Dfa Dfb Dfc Dfd Dsa Dsb Dsc Dsd ' +
  'Dwa Dwb Dwc Dwd EF ET Ocean').split(' ');
const OUT = ['', 'rf', 'sav', 'des', 'ste', 'med', 'oce', 'hum', 'dry', 'df', 'dw', 'tun', 'ice', 'alp'];
/* 쾨펜 기호를 교과서 기후로 묶는다. 고산 기후는 쾨펜 구분에 없으므로 위도로 가려낸다. */
function group(code, lat) {
  const a = Math.abs(lat);
  if ((a < 23.5 && /^C(wb|wc|fb|fc|sb|sc)$/.test(code)) || (a < 50 && /^E/.test(code))) return 'alp';
  if (/^A[fm]/.test(code)) return 'rf';
  if (/^A/.test(code)) return 'sav';
  if (/^BW/.test(code)) return 'des';
  if (/^BS/.test(code)) return 'ste';
  if (/^Cs/.test(code)) return 'med';
  if (/^Cf[bc]/.test(code)) return 'oce';
  if (code === 'Cfa') return 'hum';
  if (/^Cw/.test(code)) return 'dry';
  if (/^D[fs]/.test(code)) return 'df';
  if (/^Dw/.test(code)) return 'dw';
  return code === 'ET' ? 'tun' : 'ice';
}
const png = PNG.sync.read(readFileSync(process.argv[3]));
const B = 9, W = png.width / B, H = Math.floor(150 / 180 * png.height / B), STEP = 360 / W;   // 0.25도, 남위 60도까지
let g = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  const lat = 90 - (y + .5) * STEP, map = CODES.map(c => c === '_' || c === 'Ocean' ? 0 : OUT.indexOf(group(c, lat)));
  for (let x = 0; x < W; x++) {
    const n = new Uint16Array(OUT.length);
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) n[map[png.data[((y * B + j) * png.width + x * B + i) * 4]]]++;
    n[0] = 0; const m = Math.max(...n); g[y * W + x] = m ? n.indexOf(m) : 0;
  }
}
const near = i => { const x = i % W, y = (i - x) / W; return [
  y * W + (x + 1) % W, y * W + (x + W - 1) % W, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1].filter(k => k >= 0); };
const vote = list => { const n = new Uint32Array(OUT.length); list.forEach(v => { if (v) n[v]++; }); const m = Math.max(...n); return m ? n.indexOf(m) : 0; };
// 해안선 도형과 어긋나도 빈틈이 없도록 바다 쪽으로 조금 넓힌다 (그릴 때 땅 모양으로 잘라 낸다)
for (let k = 0; k < 8; k++) {
  const next = g.slice();
  for (let i = 0; i < g.length; i++) if (!g[i]) next[i] = vote(near(i).map(j => g[j]));
  g = next;
}
// 너무 잔 조각은 주변 기후에 합친다
for (let pass = 0; pass < 2; pass++) {
  const seen = new Uint8Array(g.length);
  for (let s = 0; s < g.length; s++) {
    if (seen[s] || !g[s]) continue;
    const v = g[s], part = [s], edge = []; seen[s] = 1;
    for (let q = 0; q < part.length; q++) for (const j of near(part[q])) {
      if (g[j] !== v) edge.push(g[j]); else if (!seen[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length < 14) { const to = vote(edge); if (to) part.forEach(i => { g[i] = to; }); }
  }
}
// 칸의 경계를 따라 고리를 만든다. 땅이 진행 방향 오른쪽에 오게 돌면 d3의 안팎 규칙과 맞는다.
const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : g[y * W + x];
const objects = {};
for (let v = 1; v < OUT.length; v++) {
  const from = new Map(), add = (a, b) => from.set(a, [...(from.get(a) ?? []), b]), id = (x, y) => y * (W + 1) + x;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === v) {
    if (at(x, y - 1) !== v) add(id(x, y), id(x + 1, y));
    if (at(x + 1, y) !== v) add(id(x + 1, y), id(x + 1, y + 1));
    if (at(x, y + 1) !== v) add(id(x + 1, y + 1), id(x, y + 1));
    if (at(x - 1, y) !== v) add(id(x, y + 1), id(x, y));
  }
  const rings = [];
  while (from.size) {
    const start = from.keys().next().value, ring = [start]; let cur = start, dir = 0;
    do {
      const outs = from.get(cur);
      // 한 점에서 만나는 두 고리가 엉키지 않게 오른쪽으로 꺾는 쪽을 고른다
      let k = 0;
      if (outs.length > 1) k = Math.max(0, outs.findIndex(o => o - cur === { 1: W + 1, [W + 1]: -1, [-1]: -(W + 1), [-(W + 1)]: 1 }[dir]));
      const nx = outs.splice(k, 1)[0]; if (!outs.length) from.delete(cur);
      dir = nx - cur; cur = nx; ring.push(cur);
    } while (cur !== start);
    rings.push(ring.map(i => [-180 + (i % (W + 1)) * STEP, 90 - Math.floor(i / (W + 1)) * STEP]));
  }
  // 바깥 고리와 구멍을 한데 두면 d3가 방향으로 구분한다
  const area = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const outer = rings.filter(r => area(r) < 0).map(r => [r]), holes = rings.filter(r => area(r) >= 0);
  const inside = ([px, py], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i], [e, f] = r[j]; if ((b > py) !== (f > py) && px < (e - a) * (py - b) / (f - b) + a) c = !c; } return c; };
  for (const h of holes) {
    const p = [(h[0][0] + h[1][0]) / 2 + 1e-4, (h[0][1] + h[1][1]) / 2 + 1e-4];
    const own = outer.filter(o => inside(p, o[0])).sort((a, b) => Math.abs(area(a[0])) - Math.abs(area(b[0])))[0];
    if (own) own.push(h);
  }
  objects[OUT[v]] = { type: 'MultiPolygon', coordinates: outer };
}
let t = simplify(presimplify(topology(objects)), 0.11);
const back = {}; for (const k in t.objects) back[k] = feature(t, t.objects[k]);
t = topology(back, 1e4);
for (const o of Object.values(t.objects)) delete o.properties;
writeFileSync(new URL('../src/data-climate.js', import.meta.url),
  `// scripts/build-climate.mjs 로 생성된 파일입니다. 직접 고치지 마세요.\nvar CLIMATE_TOPO=${JSON.stringify(t)};\n`);
