// node tests/e2e/mobile.cjs [스크린샷 폴더]  (Playwright 필요, 서버 없이 파일로 연다)
const { chromium, devices } = require('playwright'), assert = require('node:assert'), path = require('node:path');
const url = 'file://' + path.join(__dirname, '../../index.html'), out = process.argv[2];
(async () => {
  const b = await chromium.launch(), errs = [];
  // 서로 독립된 세 흐름을 동시에 돌린다
  await Promise.all([main(b, errs), modes(b, errs), desktop(b, errs)]);
  assert.deepEqual(errs, []); console.log('통과'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });

async function open(b, errs) {
  const p = await (await b.newContext(devices['iPhone 13'])).newPage();
  p.on('pageerror', e => errs.push(String(e)));
  const shot = async n => { if (!out) return; await p.waitForTimeout(550); await p.screenshot({ path: `${out}/${n}.png` }); };
  const act = (a, v) => p.locator(`[data-act="${a}"]` + (v ? `[data-v="${v}"]` : '')).first().tap();
  // 지도가 멈출 때까지 기다린 좌표
  const settled = async id => { let q, r = await p.evaluate(i => __map.at(i), id);
    do { q = r; await p.waitForTimeout(80); r = await p.evaluate(i => __map.at(i), id); } while (Math.hypot(q[0] - r[0], q[1] - r[1]) > .01);
    return r; };
  const tapOn = async id => {
    await p.waitForTimeout(60); let [x, y] = await settled(id);
    // 대표 지점이 화면 밖이거나 버튼에 가리면(예: 유럽 화면의 러시아) 전 세계로 넓혀서 누른다
    const free = () => p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]);
    if (!await free()) { await p.evaluate(() => __map.fitRegion('all')); await p.waitForTimeout(60); [x, y] = await settled(id); }
    assert.ok(await free(), id + ' 누를 수 없음');
    await p.touchscreen.tap(x, y);
  };
  const ask = () => p.locator('.ask').innerText();
  p.setDefaultTimeout(8000); await p.goto(url);
  return { p, shot, act, tapOn, ask };
}
async function main(b, errs) {
  const { p, shot, act, tapOn, ask } = await open(b, errs);
  await shot('1-explore');
  await tapOn('CHN'); await shot('2-china'); assert.match(await p.locator('.info').innerText(), /베이징/);
  await act('layer', 'culture'); await shot('3-culture');
  await act('layer', 'land'); await shot('4-mountains'); await act('kind', 'se'); await shot('5-seas');
  await tapOn('medi'); assert.match(await p.locator('.info').innerText(), /지중해/);
  await p.fill('#q', '리마'); await act('go', 'PER'); await shot('6-peru');
  assert.match(await p.locator('.info h1').innerText(), /페루/);

  await p.locator('[data-tab=quiz]').tap(); await shot('7-setup');
  await act('region', 'eur'); await act('start'); await shot('8-find');
  // 첫 문제는 일부러 틀리고, 나머지는 모두 맞힌다
  let first = true, n = 0;
  while (await p.locator('.ask').count()) {
    const name = await ask();
    const id = await p.evaluate(t => Object.values(Study.countries).find(c => c.name === t).id, name);
    await tapOn(first ? (id === 'FRA' ? 'ESP' : 'FRA') : id); 
    if (n === 0) await shot('9-picked');
    await act('answer');
    const v = await p.locator('.verdict').innerText();
    assert.equal(v, first ? '틀렸습니다' : '맞았습니다', name);
    if (n < 2) await shot('10-verdict' + n);
    first = false; n++; await act('next');
  }
  assert.equal(n, 11); assert.match(await p.locator('.info h1').innerText(), /10문제 중 9개/); await shot('11-result');
  await p.locator('[data-tab=record]').tap(); await shot('12-record');
  assert.match(await p.locator('.info h1').innerText(), /9개|10개/);
  await p.reload(); await p.locator('[data-tab=record]').tap(); assert.match(await p.locator('.info h1').innerText(), /개 나라/);
}
async function modes(b, errs) {
  const { p, shot, act, tapOn, ask } = await open(b, errs);
  for (const m of ['name', 'capital', 'climate', 'culture', 'landname', 'landfind']) {
    await p.locator('[data-tab=quiz]').tap(); await act('mode', m); await act('start'); await shot('13-' + m);
    if (m !== 'landfind') { await act('choose', '0'); await shot('14-' + m); }
    else {
      const id = await p.evaluate(t => Object.values(Study.lands).find(c => c.name === t).id, await ask());
      await tapOn(id); await act('answer'); assert.equal(await p.locator('.verdict').innerText(), '맞았습니다', id);
    }
    await act('quit');
  }
  // 기후 지도: 기후대 고르기, 땅을 눌러 기후 보기, 바다는 해제
  await p.locator('[data-tab=explore]').tap(); await act('layer', 'climate'); await shot('30-climate');
  await act('zone', 'C'); await shot('31-temperate'); await act('clim', 'med'); assert.match(await p.locator('.info h1').innerText(), /지중해성/);
  await act('zone', 'C'); await tapOn('EGY'); assert.match(await p.locator('.info').innerText(), /사막 기후\s+이집트/); await shot('32-egypt');
  await p.fill('#q', '키토 ('); await act('go', 'quito'); assert.match(await p.locator('.info').innerText(), /고산 기후/); await shot('33-quito');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
async function desktop(b, errs) {
  const d = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  d.on('pageerror', e => errs.push(String(e)));
  await d.goto(url); await d.waitForTimeout(600); if (out) await d.screenshot({ path: `${out}/20-desktop.png` });
  await d.click('[data-act=center]'); await d.waitForTimeout(600); if (out) await d.screenshot({ path: `${out}/21-atlantic.png` });
  // 모든 나라의 대표 지점을 눌러 그 나라가 잡히는지
  const miss = await d.evaluate(() => { __map.fitRegion('all'); return new Promise(r => setTimeout(() => r(
    Study.pool('find', { level: 'core' }).filter(c => __map.pickCountry(...__map.at(c.id)) !== c.id).map(c => c.name)), 600)); });
  assert.deepEqual(miss, []);
  await d.click('[data-v=climate]'); await d.waitForTimeout(600); if (out) await d.screenshot({ path: `${out}/22-climate.png` });
  await d.click('[data-act=layer][data-v=country]');
  // 가장자리에서 잘린 그린란드의 이름은 실제 땅 위에 있어야 한다
  await d.click('[data-act=center]'); await d.waitForTimeout(600);
  assert.equal(await d.evaluate(() => __map.pickCountry(...__map.at('GRL'))), 'GRL');
}
