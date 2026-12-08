// Takes the 4 screenshots of Harbor Lights Derby in headless Chromium.
// Each URL seeds a real game state through the game's own ?shot= handling;
// the page renders itself and the frame is saved unedited as JPEG (<=256 KiB).
import { chromium } from 'playwright-core';

const base = 'http://localhost:8080/';
const shots = [
  ['01-match.jpg', '?shot=match&sh=2&sa=1&minute=67'],
  ['02-title.jpg', '?shot=title'],
  ['03-goal.jpg', '?shot=goal&sh=3&sa=1&minute=78'],
  ['04-fulltime.jpg', '?shot=fulltime&sh=3&sa=2&minute=90'],
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.error('PAGE ERROR:', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.error('CONSOLE ERROR:', m.text());
});
for (const [name, query] of shots) {
  await page.goto(base + query, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `screenshots/${name}`, type: 'jpeg', quality: 82 });
  console.log('shot', name);
}
await browser.close();
