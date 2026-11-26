// 문제집 풀이(독해)·독해 단어장·이어 풀기 저장 테스트. private_items 응답을 가로채 ROWS를 돌려준다. 임시 계정은 끝에 지운다.
// 사용: ROWS=<rows.json> APP_URL=http://localhost:8765/ node book_vocab.mjs
import { chromium } from 'playwright-core';
import fs from 'fs';
const URL_ = process.env.APP_URL || 'http://localhost:8765/';
const rows = JSON.parse(fs.readFileSync(process.env.ROWS)).map(r => ({ kind: r.kind, item_id: r.item_id, data: r.data }));
const ok = (n, c, x = '') => { console.log(c ? 'PASS' : 'FAIL', n, x); if (!c) process.exitCode = 1; };
const b = await chromium.launch({ channel: 'chrome', headless: true });
const errs = [], name = 'bv' + Date.now().toString(36), PW = 'pass-word-1234';
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route('**/rest/v1/private_items*', r => r.fulfill({ json: rows }));
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
try {
  await p.goto(URL_); await p.waitForSelector('#authform');
  await p.click('[data-m=signup]'); await p.fill('[name=u]', name); await p.fill('[name=p]', PW); await p.fill('[name=p2]', PW);
  await p.click('#authform .primary'); await p.waitForSelector('[data-act=today]', { timeout: 20000 });
  await p.waitForFunction(() => VOCAB.length > 0, null, { timeout: 15000 });
  // 문제집 풀이 패널
  await p.evaluate(() => go({ name: 'practice', area: '독해' })); await p.waitForSelector('[data-act=bkrev]');
  ok('독해 탭 문제집 풀이 제목', (await p.locator('h2.lbl', { hasText: '문제집 풀이' }).count()) === 1);
  const nW = await p.evaluate(() => bookWrong().length);
  ok('틀린 문제 수 버튼', (await p.locator('[data-act=bkrev]').innerText()).includes(String(nW)), nW);
  await p.screenshot({ path: 'shots/bv-practice.png', fullPage: true });
  // 틀린 문제 보기: 3번째까지 넘기고 닫았다가 다시 열면 3번째부터
  await p.click('[data-act=bkrev]'); await p.waitForSelector('.choices');
  ok('내 답 표시', await p.locator('.choices .pill.no').count() >= 1);
  await p.click('[data-act=next]'); await p.click('[data-act=next]');
  await p.click('[data-act=quit]'); await p.waitForSelector('[data-act=bkrev]');
  ok('보기 위치 라벨', (await p.locator('[data-act=bkrev]').innerText()).includes('이어서 3/'), await p.locator('[data-act=bkrev]').innerText());
  await p.click('[data-act=bkrev]'); await p.waitForSelector('.choices');
  ok('보기 3번째부터 이어짐', await p.evaluate(() => V.i) === 2);
  await p.click('[data-act=quit]');
  // 틀린 문제 다시 풀기: 2문제 풀고 닫기 → 새로고침 → 이어서
  await p.click('[data-act=bkredo]'); await p.waitForSelector('.opts');
  for (let k = 0; k < 2; k++) { await p.click('[data-pick="0"]'); await p.click('[data-act=next]'); }
  await p.click('[data-act=quit]'); await p.waitForSelector('[data-act=bkredo]');
  await p.reload(); await p.waitForSelector('[data-act=today]'); await p.waitForFunction(() => VOCAB.length > 0);
  await p.evaluate(() => go({ name: 'practice', area: '독해' })); await p.waitForSelector('[data-act=bkredo]');
  ok('다시 풀기 위치 라벨(새로고침 후)', (await p.locator('[data-act=bkredo]').innerText()).includes('이어서 3/'), await p.locator('[data-act=bkredo]').innerText());
  await p.click('[data-act=bkredo]'); await p.waitForSelector('.opts');
  ok('다시 풀기 3번째부터', await p.evaluate(() => V.i === 2 && Object.keys(V.res).length === 2));
  await p.click('[data-act=quit]');
  // 단어장
  await p.evaluate(() => go({ name: 'practice', area: '단어' })); await p.waitForSelector('[data-act=voc]');
  ok('단어 칩과 독해 단어', (await p.locator('[data-act=voc]').first().innerText()).includes('독해 단어'));
  const ch = await p.evaluate(() => VOCAB.map(d => [d.name, d.words.length, d.from]));
  ok('50개씩 나눔', ch.length > 1 && ch.every((c, k) => c[2] === k * 50 + 1 && (k === ch.length - 1 ? c[1] <= 50 : c[1] === 50)) && ch[0][0].endsWith(' 1'), JSON.stringify(ch));
  ok('묶음 카드에 번호 범위', (await p.locator('[data-act=voc]').nth(1).innerText()).includes('51~100번'), await p.locator('[data-act=voc]').nth(1).innerText());
  await p.locator('[data-act=voc]').first().click(); await p.waitForSelector('.vcard');
  ok('처음엔 뜻 숨김', await p.locator('.vcard .vm').count() === 0);
  await p.click('[data-act=vshowr]'); ok('히라가나 버튼', await p.locator('.vcard .vr').count() === 1 && await p.locator('.vcard .vm').count() === 0);
  await p.click('[data-act=vshowm]'); ok('한글 버튼', await p.locator('.vcard .vm').count() === 1);
  const [w1, w2] = await p.$$eval('.foot.vpair button', bs => bs.map(x => x.getBoundingClientRect().width));
  ok('모른다·안다 너비 같음', Math.abs(w1 - w2) < 1, `${w1} ${w2}`);
  await p.screenshot({ path: 'shots/bv-card.png' });
  const N = await p.evaluate(() => VOCAB[0].words.length);
  await p.click('[data-act=vunk]'); await p.click('[data-act=vunk]'); await p.click('[data-act=vknow]');
  await p.click('[data-act=vclose]'); await p.reload(); await p.waitForSelector('[data-act=today]'); await p.waitForFunction(() => VOCAB.length > 0);
  await p.evaluate(() => go({ name: 'practice', area: '단어' })); await p.waitForSelector('[data-act=voc]');
  ok('단어장 진행 저장', (await p.locator('[data-act=voc]').first().innerText()).includes(`1회독 3/${N}`), await p.locator('[data-act=voc]').first().innerText());
  await p.locator('[data-act=voc]').first().click(); await p.waitForSelector('.vcard');
  for (let k = 3; k < N; k++) await p.click('[data-act=vknow]');
  ok('2회독은 모른다 2개만', await p.evaluate(() => V.st.round === 2 && V.st.list.length === 2));
  await p.screenshot({ path: 'shots/bv-round2.png' });
  await p.click('[data-act=vunk]'); await p.click('[data-act=vknow]');
  ok('3회독은 1개', await p.evaluate(() => V.st.round === 3 && V.st.list.length === 1));
  await p.click('[data-act=vknow]');
  ok('다 외움 화면', (await p.locator('.vdone').count()) === 1);
  const grown = await p.evaluate(() => { const d = VOCAB[0]; d.words.push({ w: '新A', r: 'a', m: 'a' }, { w: '新B', r: 'b', m: 'b' }); const st = vocState(d.id); return { done: st.done, list: st.list, n: st.n, round: st.round, len: d.words.length }; });
  ok('단어 추가 시 진행 유지·새 단어만', !grown.done && grown.list.length === 2 && grown.list[0] === grown.len - 2 && grown.n === grown.len && grown.round === 3, JSON.stringify(grown));
} finally {
  try { await p.evaluate(() => go('me')); await p.click('[data-act=delacc]'); await p.waitForSelector('#authform', { timeout: 20000 }); } catch (e) { console.log('계정 삭제 실패', name); process.exitCode = 1; }
}
ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
await b.close();
