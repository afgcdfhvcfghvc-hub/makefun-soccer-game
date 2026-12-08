// Main: boot the canvas, run the game loop, wire title / pause / restart,
// and seed screenshot states from the URL (?shot=title|match|goal|fulltime).
// Screenshots are real renders of this code: the seed only sets the match
// state the camera catches, nothing is drawn by hand.

import { VIEW_H, VIEW_W } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Match } from './match.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const sound = new SoundBank();
const input = new Input(canvas);
const match = new Match(sound);
const renderer = new Renderer(canvas);
const statusEl = document.getElementById('status');

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

/** Seed a deterministic state for screenshots, from the URL query. */
function applyShotSeed() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (!shot) return;
  const scoreHome = Number(q.get('sh') ?? 2);
  const scoreAway = Number(q.get('sa') ?? 1);
  const minute = Number(q.get('minute') ?? 67);
  if (shot === 'title') {
    match.state = 'title';
    return;
  }
  if (shot === 'match' || shot === 'goal' || shot === 'fulltime') {
    match.score.home = scoreHome;
    match.score.away = scoreAway;
    match.minute = minute;
    match.clockSeconds = (minute / 90) * 240;
    match.half = minute >= 45 ? 2 : 1;
    match.windIndex = minute >= 45 ? 1 : 0;
    if (shot === 'match') {
      match.state = 'play';
      match.resetPositions('home');
      // Mid-play: ball loose near the edge of the box, both teams spread out.
      match.ball.owner = null;
      match.ball.reset(880, 330);
      match.ball.vx = 60;
      match.ball.vy = -40;
      const fw = match.players.find((p) => p.team === 'home' && p.role === 'FW');
      fw.x = 900;
      fw.y = 350;
      const df = match.players.find((p) => p.team === 'away' && p.role === 'DF');
      df.x = 940;
      df.y = 320;
      match.controlled = fw;
      match.stats.home.shots = 6;
      match.stats.away.shots = 4;
      match.stats.home.passes = 41;
      match.stats.away.passes = 35;
      match.stats.home.possession = 96;
      match.stats.away.possession = 78;
    } else if (shot === 'goal') {
      match.state = 'goal';
      match.bannerTimer = 2.4;
      match.cheerTimer = 2.0;
      match.lastScorer = 'home';
      match.ball.reset(1170, 400);
      match.setBanner('GOAL! HARBOR LIGHTS', `HAYES scores — ${scoreHome} : ${scoreAway}`, 2.4);
      const fw = match.players.find((p) => p.team === 'home' && p.role === 'FW');
      fw.x = 1060;
      fw.y = 380;
      match.controlled = fw;
    } else {
      match.state = 'fulltime';
      match.stats.home.shots = 11;
      match.stats.away.shots = 8;
      match.stats.home.passes = 87;
      match.stats.away.passes = 79;
      match.stats.home.tackles = 14;
      match.stats.away.tackles = 12;
      match.stats.home.possession = 132;
      match.stats.away.possession = 108;
      match.setBanner('FULL TIME', `HARBOR LIGHTS FC WIN THE DERBY ${scoreHome} — ${scoreAway}`, 999);
    }
  }
}

applyShotSeed();

// Exposed for automated play-testing (and for anyone curious in devtools);
// the game itself never reads it.
window.__match = match;
window.__sound = sound;

let last = performance.now();
let paused = false;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (input.anyGesture) sound.unlock();

  // Global keys.
  if (input.wasPressed('m')) sound.toggleMute();
  if (input.wasPressed('p') && (match.state === 'play' || match.state === 'paused')) {
    if (match.state === 'play') {
      match.prevState = 'play';
      match.state = 'paused';
    } else {
      match.state = match.prevState;
    }
    sound.click();
  }
  if (match.state === 'title' && (input.wasPressed('Enter') || input.mousePressed)) {
    sound.unlock();
    sound.click();
    match.startMatch();
    announce('Kick-off. Harbor Lights versus Dockside United.');
  } else if (match.state === 'fulltime' && (input.wasPressed('r') || input.mousePressed)) {
    sound.unlock();
    sound.click();
    match.startMatch();
    announce('Kick-off. Harbor Lights versus Dockside United.');
  }

  if (!paused) match.update(dt, input);
  renderer.draw(match, input);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Keep the tab honest: a hidden tab still advances the clock when it returns.
document.addEventListener('visibilitychange', () => {
  last = performance.now();
});
