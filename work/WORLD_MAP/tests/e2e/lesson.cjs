// node tests/e2e/lesson.cjs [스크린샷 폴더]  단원 화면: 12개 단원을 모두 열고, 가리기와 모든 종류의 문제를 푼다
const { chromium, devices } = require('playwright'), assert = require('node:assert'), path = require('node:path');
const url = 'file://' + path.join(__dirname, '../../index.html'), out = process.argv[2];
(async () => {
  const b = await chromium.launch(), errs = [];
  async function open() {
    const p = await (await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' })).newPage();
    p.on('pageerror', e => errs.push(String(e))); p.setDefaultTimeout(8000); await p.goto(url); await p.locator('[data-tab=lesson]').tap(); return p;
  }
  const shot = async (p, n) => { if (out) { await p.waitForTimeout(200); await p.screenshot({ path: `${out}/L-${n}.png` }); } };
  const ids = ['ocean', 'river', 'latitude', 'easia', 'mideast', 'europe', 'africa', 'anglo', 'latin', 'oceania', 'economy', 'polar'];
  async function run(group) {
    const p = await open(); if (group.includes('ocean')) await shot(p, '00-home');
    for (const id of group) {
      await p.locator(`[data-act=lesson][data-v=${id}]`).tap(); await shot(p, id + '-1');
      await p.locator('[data-act=veil][data-v="1"]').tap();
      const cz = p.locator('.cz').first(); await cz.tap(); assert.ok(await cz.evaluate(e => e.classList.contains('open')), id); await shot(p, id + '-2');
      for (const part of ['blank', 'fact', 'app']) {
        const btn = p.locator(`[data-act=bookq][data-v=${part}]`); if (!await btn.count()) continue;
        await btn.tap(); let n = 0;
        // 정답을 골라 끝까지 푼다. 첫 문제는 일부러 틀린다
        while (await p.locator('.choices').count()) {
          const want = await p.evaluate(() => Book.q[document.querySelector('.choices').dataset.q].answer);
          if (part === 'app') assert.ok(await p.evaluate(() => { const q = Book.q[document.querySelector('.choices').dataset.q], pins = __map.pins(), r = document.querySelector('#map').getBoundingClientRect(), z = document.querySelector('#zfit').parentElement.getBoundingClientRect();
            return (!q.view || pins.length >= 1) && pins.every(([t, x, y]) => t && x > 5 && y > 5 && x < r.width - 5 && y < r.height - 5 && !(x > z.left - r.left - 8 && y > z.top - r.top - 8)); }), id + ' 표시가 안 보임 ' + n);
          if (n === 0 || part === 'app') await shot(p, `${id}-q-${part}${n}`);
          const labels = await p.locator('.choices button').allTextContents();
          await p.locator('.choices button').nth(n ? labels.indexOf(want) : labels.findIndex(x => x !== want)).tap();
          const v = await p.locator('.verdict').innerText(); assert.equal(v, n ? '맞았습니다' : '틀렸습니다', id + part + n);
          if (n === 0) await shot(p, `${id}-v-${part}`);
          await p.locator('[data-act=next]').tap(); assert.ok(++n < 40);
        }
        assert.match(await p.locator('.info h1').innerText(), /맞혔습니다/); await p.locator('[data-act=backles]').tap();
      }
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#panel').scrollWidth <= innerWidth), id + ' 가로 넘침');
      await p.locator('[data-act=backhome]').tap();
    }
  }
  async function taps() {
    const p = await open();
    await p.locator('[data-act=lesson][data-v=mideast]').tap();
    let [x, y] = await p.evaluate(() => __map.at('SAU')); await p.touchscreen.tap(x, y + 8); assert.equal(await p.locator('.it.on .it-h b').innerText(), '사우디아라비아'); await shot(p, 'tap-saudi');
    await p.locator('[data-act=bookfind]').tap(); assert.ok(await p.locator('[data-act=answer]').count()); await p.locator('[data-act=quit]').tap();
    await p.locator('[data-act=backhome]').tap(); await p.locator('[data-act=lesson][data-v=latitude]').tap();
    [x, y] = await p.evaluate(() => __map.at('AUS')); await p.touchscreen.tap(x, y); assert.match(await p.locator('#lat').innerText(), /남위 2\d°, 저위도/); await shot(p, 'tap-lat');
    await p.locator('[data-tab=explore]').tap(); [x, y] = await p.evaluate(() => __map.at('CHN')); await p.touchscreen.tap(x, y); assert.match(await p.locator('.info').innerText(), /세계의 공장/);
    const d = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); d.on('pageerror', e => errs.push(String(e)));
    await d.goto(url); await d.click('[data-tab=lesson]'); await d.click('[data-act=lesson][data-v=europe]'); await d.waitForTimeout(600); await shot(d, 'desktop');
  }
  await Promise.all([...[0, 1, 2, 3, 4, 5].map(k => run([ids[k], ids[11 - k]])), taps()]);
  assert.deepEqual(errs, []); console.log('통과'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
