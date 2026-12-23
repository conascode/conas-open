// node --test tests/*.test.js
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const ctx = vm.createContext({ console });
for (const f of ['d3-array.min.js', 'd3-geo.min.js', 'topojson-client.min.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../lib', f), 'utf8'), ctx);
for (const f of ['data-geo.js', 'data-climate.js', 'data-study.js', 'study.js']) vm.runInContext(src(f), ctx);
const { Study, GEO_TOPO, GEO_INFO, TIPS, LANDS, CAPITALS } = ctx;
const shapes = new Set(GEO_TOPO.objects.c.geometries.map(g => g.id));

test('문제로 나오는 모든 나라에 도형, 이름, 수도, 지역, 문화권이 있다', () => {
  for (const c of Study.pool('find', { level: 'all' })) {
    assert.ok(shapes.has(c.id), c.id); assert.match(c.name, /[가-힣]/);
    assert.ok(c.region && c.culture, c.id);
    if (!ctx.CAPITAL_NOTE[c.id]) assert.ok(c.capital, c.id + ' 수도');
  }
  const names = Study.pool('find', { level: 'all' }).map(c => c.name);
  assert.equal(new Set(names).size, names.length);
});
test('핵심 국가와 수도 표의 코드가 모두 실제 나라다', () => {
  for (const id of [...Object.keys(TIPS), ...Object.keys(CAPITALS)]) assert.ok(GEO_INFO[id]?.un, id);
});
test('지형 자료가 온전하다', () => {
  assert.equal(new Set(LANDS.map(l => l.id)).size, LANDS.length);
  for (const l of LANDS) assert.ok(l.n && l.d && l.p.length, l.id);
});
test('보기는 항상 서로 다른 네 개이고 정답이 들어 있다', () => {
  for (const mode of ['name', 'capital', 'culture', 'climate', 'landname'])
    for (const it of Study.pool(mode, { level: 'all' })) {
      const c = Study.choices(mode, it);
      assert.equal(c.length, 4, mode + it.id); assert.equal(new Set(c).size, 4);
      assert.ok(c.includes(Study.answerOf(mode, it)));
    }
});
test('복습 간격: 같은 날 또 맞혀도 단계는 한 번만 오르고, 틀리면 처음으로 돌아간다', () => {
  assert.equal(Study.grade('find', 'KOR', true, 100).b, 1);
  assert.equal(Study.grade('find', 'KOR', true, 100).b, 1);
  assert.equal(Study.due(100).length, 0); assert.equal(Study.due(101).length, 1);
  assert.equal(Study.grade('find', 'KOR', true, 101).b, 2);
  assert.equal(Study.grade('find', 'KOR', false, 102).b, 0);
  assert.equal(Study.due(102).length, 1);
});
test('기후 문제의 대표 지역은 지도 데이터의 기후와 일치한다', () => {
  const { d3, topojson, CLIMATE_TOPO, CLIMATES, CLIMATE_GROUPS, PLACES } = ctx;
  const fs = Object.entries(CLIMATE_TOPO.objects).map(([k, o]) => [k, topojson.feature(CLIMATE_TOPO, o)]);
  assert.deepEqual(fs.map(f => f[0]).sort(), Object.keys(CLIMATES).sort());
  assert.deepEqual(Object.values(CLIMATE_GROUPS).flatMap(g => [...g.of]).sort(), Object.keys(CLIMATES).sort());
  for (const p of PLACES) assert.deepEqual(fs.filter(([, f]) => d3.geoContains(f, p.at)).map(f => f[0]), [p.climate], p.name);
  for (const k in CLIMATES) assert.ok(PLACES.some(p => p.climate === k), k + ' 대표 지역 없음');
});
