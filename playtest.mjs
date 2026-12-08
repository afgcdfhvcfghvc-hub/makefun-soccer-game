// Headless play-test of Harbor Lights Derby: drives the real game with
// keyboard input and checks every state transition (title, kick-off, play,
// goal, full time, restart) plus movement, passing and scoring.
import { chromium } from 'playwright-core';

const exe = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('CONSOLE: ' + m.text());
});
const state = () =>
  page.evaluate(() => {
    const m = window.__match;
    const c = m.controlled;
    return {
      state: m.state,
      score: `${m.score.home}-${m.score.away}`,
      clock: m.clockText(),
      minute: Math.round(m.minute),
      ball: { x: Math.round(m.ball.x), y: Math.round(m.ball.y), owner: m.ball.owner ? m.ball.owner.name : null, speed: Math.round(m.ball.speed()) },
      controlled: c ? { name: c.name, x: Math.round(c.x), y: Math.round(c.y), stamina: Math.round(c.stamina) } : null,
    };
  });

await page.goto('http://localhost:8080/', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
console.log('1 title:', JSON.stringify(await state()));

// Start the match with Enter.
await page.keyboard.press('Enter');
await page.waitForTimeout(2200);
console.log('2 after Enter (expect play):', JSON.stringify(await state()));

// Move right for 1s: the controlled player should travel right.
const before = await state();
await page.keyboard.down('d');
await page.waitForTimeout(1000);
await page.keyboard.up('d');
const after = await state();
console.log('3 moved right:', before.controlled.x, '->', after.controlled.x, '(dx=' + (after.controlled.x - before.controlled.x) + ')');

// Sprint drains stamina.
await page.keyboard.down('Shift');
await page.keyboard.down('w');
await page.waitForTimeout(1200);
await page.keyboard.up('w');
await page.keyboard.up('Shift');
console.log('4 after sprint (stamina < 100):', JSON.stringify((await state()).controlled));

// Pass with X (only works if the controlled player has the ball; if not, skip).
await page.keyboard.press('x');
await page.waitForTimeout(400);
console.log('5 after pass attempt:', JSON.stringify(await state()));

// Force a goal: loose ball 180px from the away goal, struck hard at it.
await page.evaluate(() => {
  const m = window.__match;
  if (m.ball.owner) m.releaseBall(m.ball.owner);
  m.ball.owner = null;
  m.ball.x = 1000;
  m.ball.y = 400;
  m.ball.strike(1184, 400, 800, 40);
  m.ball.lastTouch = 'home';
});
await page.waitForTimeout(1200);
console.log('6 after shot (expect goal, score 1-0):', JSON.stringify(await state()));
// Timeline: log the state every 400ms for 6s to check goal -> kickoff -> play.
for (let i = 0; i < 15; i++) {
  await page.waitForTimeout(400);
  const s = await state();
  console.log(`  t+${((i + 1) * 0.4 + 1.2).toFixed(1)}s: ${s.state} ${s.score} clock ${s.clock}`);
}

// Fast-forward to full time. Force a non-draw score first so the match
// ends instead of going to golden-goal extra time.
await page.evaluate(() => {
  const m = window.__match;
  m.score.home = 2;
  m.score.away = 1;
  m.clockSeconds = 239;
});
let fulltimeAt = -1;
for (let i = 0; i < 20; i++) {
  await page.waitForTimeout(300);
  if ((await state()).state === 'fulltime') {
    fulltimeAt = i;
    break;
  }
}
console.log('8 at full time (expect fulltime, reached after ~' + (fulltimeAt * 0.3).toFixed(1) + 's):', JSON.stringify(await state()));

// Restart with R (only once full time is showing).
await page.keyboard.press('r');
await page.waitForTimeout(2200);
console.log('9 after R restart (expect play, 0-0):', JSON.stringify(await state()));

// Pause / resume.
await page.keyboard.press('p');
await page.waitForTimeout(300);
console.log('10 paused:', (await state()).state);
await page.keyboard.press('p');
await page.waitForTimeout(300);
console.log('11 resumed:', (await state()).state);

// Let it run unattended for 5s to shake out runtime errors.
await page.waitForTimeout(5000);
console.log('12 after 5s idle play:', JSON.stringify(await state()));
console.log('ERRORS:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
