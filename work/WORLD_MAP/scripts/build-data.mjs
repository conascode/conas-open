// 지도 데이터 생성: node scripts/build-data.mjs <node_modules 경로>
// 필요 패키지: world-atlas world-countries all-the-cities topojson-client topojson-server topojson-simplify
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(resolve(process.argv[2] ?? 'node_modules', 'x.js'));
const topo = require('world-atlas/countries-50m.json');
const countries = require('world-countries');
const cities = require('all-the-cities');
const { feature, merge } = require('topojson-client');
const { topology } = require('topojson-server');
const { presimplify, simplify } = require('topojson-simplify');
const { geoCentroid } = require('d3-geo');

const byNum = new Map(countries.map(c => [c.ccn3, c]));
const special = { Kosovo: 'XKX', Somaliland: 'SOM', 'N. Cyprus': 'CYP' };
const groups = new Map();
const push = (id, g) => groups.set(id, [...(groups.get(id) ?? []), g]);

for (const g of topo.objects.countries.geometries) {
  const id = special[g.properties.name] ?? byNum.get(g.id)?.cca3 ?? `_${g.properties.name}`;
  if (id !== 'RUS') { push(id, g); continue; }
  // 원본은 크림반도를 러시아에 넣는다. 유엔·대한민국 정부 입장에 맞춰 우크라이나로 옮긴다.
  const keep = [];
  for (const arcs of g.arcs) {
    const [x, y] = geoCentroid(feature(topo, { type: 'Polygon', arcs }));
    if (x > 32 && x < 36.7 && y > 44.2 && y < 46.3) push('UKR', { type: 'Polygon', arcs });
    else keep.push(arcs);
  }
  if (keep.length === g.arcs.length) throw new Error('크림반도 폴리곤을 찾지 못함');
  push('RUS', { ...g, arcs: keep });
}
const features = [...groups].map(([id, gs]) => ({ type: 'Feature', id, properties: {}, geometry: merge(topo, gs) }));
let out = presimplify(topology({ c: { type: 'FeatureCollection', features } }));
// 작은 섬이 점으로 찌그러지지 않게 고리마다 가장 중요한 점 10개는 남긴다
for (const a of out.arcs) {
  const [p, q] = [a[0], a[a.length - 1]];
  if (p[0] === q[0] && p[1] === q[1]) [...a].sort((x, y) => y[2] - x[2]).slice(0, 10).forEach(pt => { pt[2] = Infinity; });
}
out = simplify(out, 0.012);
out = topology({ c: feature(out, out.objects.c) }, 1e5);
for (const g of out.objects.c.geometries) delete g.properties;

const info = {};
for (const c of countries) {
  if (!groups.has(c.cca3)) { if (c.unMember) console.log('도형 없음:', c.cca3); continue; }
  const cap = cities.find(x => x.country === c.cca2 && x.featureCode === 'PPLC');
  info[c.cca3] = { un: c.unMember ? 1 : 0, r: c.region, s: c.subregion, n: c.translations.kor?.common,
    c: cap ? cap.loc.coordinates.map(v => +v.toFixed(2)) : null };
}
writeFileSync(new URL('../src/data-geo.js', import.meta.url),
  `// scripts/build-data.mjs 로 생성된 파일입니다. 직접 고치지 마세요.\nvar GEO_TOPO=${JSON.stringify(out)};\nvar GEO_INFO=${JSON.stringify(info)};\n`);
