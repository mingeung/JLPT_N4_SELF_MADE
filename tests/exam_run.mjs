// 문제집 모의고사 영역별 오답 돌리기·풀기 전 저장/메모 테스트. private_items 응답을 ROWS로 가로챈다. 임시 계정은 끝에 지운다.
// 사용: ROWS=<rows.json> APP_URL=http://localhost:8765/ node exam_run.mjs
import { chromium } from 'playwright-core';
import fs from 'fs';
const URL_ = process.env.APP_URL || 'http://localhost:8765/';
const rows = JSON.parse(fs.readFileSync(process.env.ROWS)).map(r => ({ kind: r.kind, item_id: r.item_id, data: r.data }));
const ok = (n, c, x = '') => { console.log(c ? 'PASS' : 'FAIL', n, x); if (!c) process.exitCode = 1; };
const b = await chromium.launch({ channel: 'chrome', headless: true });
const errs = [], name = 'er' + Date.now().toString(36), PW = 'pass-word-1234';
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route('**/rest/v1/private_items*', r => r.fulfill({ json: rows }));
await ctx.route('**/storage/v1/**', r => r.fulfill({ json: [] }));
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
const openExam = async () => { await p.evaluate(() => go('exams')); await p.click(`[data-exam="${await p.evaluate(() => PRIV_EXAMS[0].no)}"]`); await p.waitForSelector('[data-act=exrun]'); };
const card = a => p.locator(`[data-runarea="${a}"]`);
try {
  await p.goto(URL_); await p.waitForSelector('#authform');
  await p.click('[data-m=signup]'); await p.fill('[name=u]', name); await p.fill('[name=p]', PW); await p.fill('[name=p2]', PW);
  await p.click('#authform .primary'); await p.waitForSelector('[data-act=today]', { timeout: 20000 });
  await p.waitForFunction(() => PRIV_EXAMS.length > 0, null, { timeout: 15000 });
  await openExam();
  ok('틀린 문제 60개(헷갈린 포함)', (await p.locator('[data-act=exreview]').innerText()).includes('60'), await p.locator('[data-act=exreview]').innerText());
  ok('헷갈린 문제 버튼 없어짐', await p.locator('[data-act=exflag]').count() === 0);
  const areas = await p.$$eval('[data-act=exrun]', bs => bs.map(x => x.dataset.runarea));
  const counts = await p.evaluate(as => as.map(a => runBase(PRIV_EXAMS[0].no, a).length), areas);
  ok('영역 카드', areas.length >= 3 && counts.reduce((x, y) => x + y, 0) === 60, JSON.stringify([areas, counts]));
  await p.screenshot({ path: 'shots/er-panel.png', fullPage: true });
  const A = areas[0], N = counts[0];
  // 풀기 전 저장·메모
  await card(A).click(); await p.waitForSelector('.opts');
  ok('제목 1회독', (await p.locator('header .t').innerText()).includes(`${A} 1회독 · 1/${N}`), await p.locator('header .t').innerText());
  ok('풀기 전 저장 버튼', await p.locator('.qtools [data-act=bm]').count() === 1);
  await p.click('.qtools [data-act=bm]'); ok('저장됨', (await p.locator('.qtools [data-act=bm]').innerText()).includes('★'));
  await p.click('.qtools summary'); await p.fill('.qtools textarea', '테스트 메모'); await p.waitForTimeout(100);
  ok('메모 저장', await p.evaluate(() => store.notes[V.ids[0]] === '테스트 메모'));
  await p.screenshot({ path: 'shots/er-tools.png' });
  // 첫 문제는 오답, 나머지는 정답 → 2회독은 1문제
  const firstQ = await p.evaluate(() => V.ids[0]);
  await p.evaluate(() => pick((Q[V.ids[V.i]].a + 1) % Q[V.ids[V.i]].c.length));
  ok('풀고 나면 해설 메모에 이어짐', await p.locator('.exp textarea').inputValue() === '테스트 메모');
  await p.click('[data-act=next]');
  await p.evaluate(() => pick(Q[V.ids[V.i]].a)); await p.click('[data-act=quit]'); await p.waitForSelector('[data-act=exrun]');
  ok('카드에 진행 표시', (await card(A).innerText()).includes(`1회독 · 2/${N}`), await card(A).innerText());
  await p.reload(); await p.waitForSelector('[data-act=today]'); await p.waitForFunction(() => PRIV_EXAMS.length > 0); await openExam();
  await card(A).click(); await p.waitForSelector('.opts');
  ok('새로고침 후 3번째부터', await p.evaluate(() => V.i === 2), await p.evaluate(() => V.i));
  while (await p.evaluate(() => V.i < V.ids.length)) {
    await p.evaluate(() => { const q = Q[V.ids[V.i]]; if (!V.res[q.id]) pick(q.a); });
    const last = await p.evaluate(() => V.i === V.ids.length - 1);
    await p.click('[data-act=next]'); if (last) break;
  }
  await p.waitForSelector('[data-act=exrun]');
  ok('2회독은 틀린 1문제만', (await card(A).innerText()).includes('2회독 · 틀린 1문제'), await card(A).innerText());
  await card(A).click(); await p.waitForSelector('.opts');
  ok('2회독 문제가 틀린 그 문제', await p.evaluate(f => V.ids.length >= 1 && V.ids[0] === f && V.title.includes('2회독'), firstQ));
  await p.evaluate(() => { for (const id of V.ids) V.res[id] = { pick: Q[id].a, ok: true }; V.i = V.ids.length - 1; render(); });
  ok('마지막 버튼 이름', (await p.locator('[data-act=next]').innerText()).includes('회독 끝내기'));
  await p.click('[data-act=next]'); await p.waitForSelector('[data-act=exrun]');
  ok('완료 표시', (await card(A).innerText()).includes('2회독 만에 다 맞혔어요'), await card(A).innerText());
  await p.screenshot({ path: 'shots/er-done.png', fullPage: true });
} finally {
  try { await p.evaluate(() => go('me')); await p.click('[data-act=delacc]'); await p.waitForSelector('#authform', { timeout: 20000 }); } catch (e) { console.log('계정 삭제 실패', name); process.exitCode = 1; }
}
ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
await b.close();
