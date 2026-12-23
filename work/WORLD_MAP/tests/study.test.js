// node --test tests/*.test.js
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const ctx = vm.createContext({ console });
for (const f of ['d3-array.min.js', 'd3-geo.min.js', 'topojson-client.min.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../lib', f), 'utf8'), ctx);
for (const f of ['data-geo.js', 'data-climate.js', 'data-study.js', 'data-book.js', 'study.js', 'book.js']) vm.runInContext(src(f), ctx);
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
test('단원: 모든 항목이 지도에 있고, 문제마다 겹치지 않는 보기와 정답이 있다', () => {
  const { Book, LANDS, CONTINENTS } = ctx, land = new Set(LANDS.map(l => l.id));
  assert.equal(Book.lessons.length, 12);
  for (const l of Book.lessons) for (const [id] of l.items) assert.ok(shapes.has(id) || land.has(id) || CONTINENTS[id], id);
  for (const q of Object.values(Book.q)) {
    const c = Study.choices('book', q);
    assert.ok(c.includes(q.answer), q.id); assert.equal(new Set(c).size, c.length, q.id); assert.ok(c.length >= 2 && c.length <= 4, q.id);
    assert.ok(!/[{}|]/.test(q.stem + q.tip + q.answer), q.id);
  }
});
test('단원: GDP 순위는 큰 값부터다', () => {
  for (const r of ctx.Book.lesson('economy').ranks) assert.deepEqual([...r.rows].map(x => x[1]), [...r.rows].map(x => x[1]).sort((a, b) => b - a), r.name);
});
test('지역을 여러 곳 고르면 그 지역의 나라가 모두, 그리고 그 나라만 나온다', () => {
  const n = r => Study.pool('find', { region: r, level: 'all' });
  assert.equal(n(['eur', 'afr']).length, n('eur').length + n('afr').length);
  assert.ok(n(['eur', 'afr']).every(c => c.region === 'eur' || c.region === 'afr'));
  assert.equal(n('all').length, n(ctx.REGIONS.slice(1).map(r => r.id)).length);
});
test('무제한: 한 바퀴를 다 돌아야 반복되고, 틀린 문제는 곧 다시 나오며, 같은 문제가 이어지지 않는다', () => {
  for (const scope of [{ region: ['eas'], level: 'core' }, { region: ['eur', 'oce'], level: 'all' }]) {
    const size = Study.pool('name', scope).length, list = Study.refill([], 0, 'name', scope);
    assert.equal(new Set(list.slice(0, size).map(q => q.id)).size, size);
    for (let i = 0; i < 400; i++) {
      const wrong = i % 7 === 3; Study.grade('name', list[i].id, !wrong);
      Study.refill(list, i, 'name', scope); if (wrong) Study.requeue(list, i);
      assert.ok(list[i + 1] && list[i + 1].id !== list[i].id, i);
      if (wrong) assert.ok(list.slice(i + 2, i + 12).some(q => q.again && q.id === list[i].id), i);
    }
  }
  Study.reset();
});
