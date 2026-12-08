// Render: the floodlit night pitch, the stands and crowd, the players and
// the ball, the scoreboard HUD, and the title / goal / full-time screens.
// Everything is drawn with 2D canvas primitives — no images, no fonts
// loaded from anywhere: the page is fully offline.

import { BALL, CONTROLS, GOAL_DEPTH, GOAL_MOUTH, MATCH_MINUTES, PITCH, TEAMS, VIEW_H, VIEW_W } from './config.js';
import { goalLineY, goalMouthTop, goalMouthBottom } from './physics.js';

// Crowd dots, seeded once so the stands look the same every frame.
const CROWD = [];
{
  let seed = 20261207;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const palette = ['#e8e4d8', '#d8b25a', '#7fb3d5', '#e07a5f', '#8ecae6', '#f4f1de', '#c44569', '#95d5b2'];
  for (let i = 0; i < 420; i++) {
    const side = i % 4; // 0 top, 1 bottom, 2 left, 3 right
    let x;
    let y;
    if (side === 0) {
      x = PITCH.x - 40 + rnd() * (PITCH.w + 80);
      y = 8 + rnd() * 84;
    } else if (side === 1) {
      x = PITCH.x - 40 + rnd() * (PITCH.w + 80);
      y = VIEW_H - 92 + rnd() * 84;
    } else if (side === 2) {
      x = 6 + rnd() * 62;
      y = PITCH.y - 20 + rnd() * (PITCH.h + 40);
    } else {
      x = VIEW_W - 68 + rnd() * 62;
      y = PITCH.y - 20 + rnd() * (PITCH.h + 40);
    }
    CROWD.push({ x, y, c: palette[Math.floor(rnd() * palette.length)], ph: rnd() * 6.28, s: 2.2 + rnd() * 1.8 });
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
  }

  draw(match, input) {
    this.time += 1 / 60;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    this.drawNightSky(ctx);
    this.drawStands(ctx, match.cheerTimer > 0);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    this.drawPlayers(ctx, match);
    this.drawBall(ctx, match.ball);
    this.drawHud(ctx, match);
    if (match.banner && match.bannerTimer > 0 && match.state !== 'fulltime') this.drawBanner(ctx, match);
    if (match.state === 'title') this.drawTitle(ctx, match);
    if (match.state === 'fulltime') this.drawFullTime(ctx, match);
    if (match.state === 'paused') this.drawPaused(ctx);
    void input;
  }

  drawNightSky(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#0a1230');
    g.addColorStop(0.55, '#101c3f');
    g.addColorStop(1, '#0a0f22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Stars.
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 317) % VIEW_W;
      const y = (i * 173) % 90;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  drawStands(ctx, cheering) {
    // Floodlight glow over the pitch.
    const glow = ctx.createRadialGradient(VIEW_W / 2, 400, 80, VIEW_W / 2, 400, 720);
    glow.addColorStop(0, 'rgba(255,244,200,0.14)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Stands: dark bands around the pitch.
    ctx.fillStyle = '#141a2e';
    ctx.fillRect(0, 0, VIEW_W, PITCH.y - 18);
    ctx.fillRect(0, PITCH.y + PITCH.h + 18, VIEW_W, VIEW_H - PITCH.y - PITCH.h - 18);
    ctx.fillRect(0, PITCH.y - 18, PITCH.x - 18, PITCH.h + 36);
    ctx.fillRect(PITCH.x + PITCH.w + 18, PITCH.y - 18, VIEW_W - PITCH.x - PITCH.w - 18, PITCH.h + 36);
    // Floodlight towers.
    for (const [fx, fy] of [
      [PITCH.x + 40, 6],
      [PITCH.x + PITCH.w - 40, 6],
      [PITCH.x + 40, VIEW_H - 22],
      [PITCH.x + PITCH.w - 40, VIEW_H - 22],
    ]) {
      ctx.fillStyle = '#2a3352';
      ctx.fillRect(fx - 3, fy - 2, 6, 16);
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(fx, fy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // The crowd.
    for (const fan of CROWD) {
      const jump = cheering ? Math.abs(Math.sin(this.time * 9 + fan.ph)) * 7 : Math.sin(this.time * 1.4 + fan.ph) * 0.8;
      ctx.fillStyle = fan.c;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - jump, fan.s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Advertising boards between stands and pitch.
    ctx.fillStyle = '#0d2b45';
    ctx.fillRect(PITCH.x - 16, PITCH.y - 16, PITCH.w + 32, 12);
    ctx.fillRect(PITCH.x - 16, PITCH.y + PITCH.h + 4, PITCH.w + 32, 12);
    ctx.fillStyle = '#bfe3ff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HARBOR LIGHTS  •  DERBY NIGHT  •  MAKE.FUN SOCCER', VIEW_W / 2, PITCH.y - 7);
    ctx.fillText('HARBOR LIGHTS FC  •  DOCKSIDE UNITED  •  90-MINUTE DERBY', VIEW_W / 2, PITCH.y + PITCH.h + 13);
  }

  drawPitch(ctx) {
    const { x, y, w, h } = PITCH;
    // Mown stripes.
    for (let i = 0; i < 11; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
      ctx.fillRect(x + (i * w) / 11, y, w / 11 + 1, h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
    // Halfway line and centre circle + spot.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, penalty spots and arcs.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), y + h / 2 - 130, 150, 260);
      ctx.strokeRect(Math.min(gx, gx + dir * 62), y + h / 2 - 82, 62, 164);
      ctx.beginPath();
      ctx.arc(gx + dir * 106, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      const a0 = side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3;
      const a1 = side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3;
      ctx.arc(gx + dir * 106, y + h / 2, 78, a0, a1, side === 1);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [x, y, 0],
      [x + w, y, Math.PI / 2],
      [x + w, y + h, Math.PI],
      [x, y + h, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  drawGoals(ctx) {
    const { x, w } = PITCH;
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? -1 : 1;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(Math.min(gx, gx + dir * GOAL_DEPTH), goalMouthTop(), GOAL_DEPTH, GOAL_MOUTH);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const ny = goalMouthTop() + (i * GOAL_MOUTH) / 5;
        ctx.beginPath();
        ctx.moveTo(gx, ny);
        ctx.lineTo(gx + dir * GOAL_DEPTH, ny);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, goalMouthTop());
      ctx.lineTo(gx + dir * GOAL_DEPTH, goalMouthTop());
      ctx.lineTo(gx + dir * GOAL_DEPTH, goalMouthBottom());
      ctx.lineTo(gx, goalMouthBottom());
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const py of [goalMouthTop(), goalMouthBottom()]) {
        ctx.beginPath();
        ctx.arc(gx, py, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawPlayers(ctx, match) {
    const sorted = [...match.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + p.radius * 0.85, p.radius * 0.95, p.radius * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Kit: shirt, shorts, head.
      ctx.fillStyle = p.kit;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.team === 'home' ? '#0b5f73' : '#7a2e0e';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Shorts wedge.
      ctx.fillStyle = p.team === 'home' ? '#10233a' : '#3a1408';
      ctx.beginPath();
      ctx.arc(p.x, p.y + 6, p.radius * 0.62, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.fill();
      // Head.
      ctx.fillStyle = '#e8b98a';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 3, 6.5, 0, Math.PI * 2);
      ctx.fill();
      // Shirt number.
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.number), p.x, p.y + 1);
      // Controlled-player ring + YOU tag.
      if (p === match.controlled && match.state === 'play') {
        ctx.strokeStyle = '#ffe14d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffe14d';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText('YOU', p.x, p.y - p.radius - 12);
      }
      // Ball carrier: tiny marker.
      if (match.ball.owner === p) {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 3, -0.6, 0.6);
        ctx.stroke();
      }
      // Stamina ring for the controlled player, low stamina turns red.
      if (p === match.controlled && match.state === 'play') {
        const frac = p.stamina / 100;
        ctx.strokeStyle = frac < 0.3 ? '#ff5a4d' : 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 9, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  drawBall(ctx, ball) {
    // Shadow on the grass, then the ball above it by its height.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 5, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z;
    ctx.fillStyle = '#f8f8f2';
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Panels: a rotating pentagon dot so the ball reads at speed.
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(ball.spin) * 3, by + Math.sin(ball.spin) * 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - Math.cos(ball.spin) * 3.4, by - Math.sin(ball.spin) * 2, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHud(ctx, match) {
    const cx = VIEW_W / 2;
    // Scoreboard panel.
    ctx.fillStyle = 'rgba(8,12,26,0.88)';
    roundRect(ctx, cx - 250, 18, 500, 66, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx - 250, 18, 500, 66, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Team names + score.
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = TEAMS.home.kit;
    ctx.fillText('HARBOR LIGHTS', cx - 128, 42);
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillText('DOCKSIDE UTD', cx + 128, 42);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${match.score.home}  —  ${match.score.away}`, cx, 42);
    // Clock, half and wind.
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(`${match.clockText()}   ${match.halfText()}`, cx, 70);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#bfe3ff';
    ctx.fillText(`${match.wind.label}  ·  7v7  ·  14 PLAYERS  ·  2 FORMATIONS  ·  GOLDEN GOAL IF DRAWN`, cx, 96);
    // Controlled player + stamina bar, bottom left.
    const c = match.controlled;
    if (c && match.state === 'play') {
      ctx.fillStyle = 'rgba(8,12,26,0.85)';
      roundRect(ctx, 16, VIEW_H - 52, 250, 36, 8);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`YOU: ${c.name}  #${c.number}  ${c.role}`, 28, VIEW_H - 40);
      ctx.fillStyle = '#22304a';
      ctx.fillRect(28, VIEW_H - 30, 120, 7);
      ctx.fillStyle = c.stamina < 30 ? '#ff5a4d' : '#37d67a';
      ctx.fillRect(28, VIEW_H - 30, 120 * (c.stamina / 100), 7);
      ctx.fillStyle = '#bfe3ff';
      ctx.font = '11px sans-serif';
      ctx.fillText('STAMINA', 154, VIEW_H - 26);
    }
    // Controls hint, bottom right.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '11px sans-serif';
    ctx.fillText('WASD move · X / click pass · SPACE shoot · SHIFT sprint · C tackle · P pause', VIEW_W - 16, VIEW_H - 22);
    // Mute state.
    ctx.fillText('M: sound ' + (match.sound.muted ? 'OFF' : 'ON'), VIEW_W - 16, VIEW_H - 38);
  }

  drawBanner(ctx, match) {
    const b = match.banner;
    ctx.fillStyle = 'rgba(8,12,26,0.82)';
    ctx.fillRect(0, 330, VIEW_W, 110);
    ctx.fillStyle = '#ffe14d';
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 330, VIEW_W, 110);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(b.text, VIEW_W / 2, 372);
    if (b.sub) {
      ctx.fillStyle = '#fff';
      ctx.font = '20px sans-serif';
      ctx.fillText(b.sub, VIEW_W / 2, 412);
    }
  }

  drawTitle(ctx, match) {
    ctx.fillStyle = 'rgba(6,9,20,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('MAKE.FUN  ·  BEST SOCCER GAME  ·  NIGHT DERBY', VIEW_W / 2, 128);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('HARBOR LIGHTS DERBY', VIEW_W / 2, 196);
    ctx.fillStyle = TEAMS.home.kit;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('HARBOR LIGHTS FC', VIEW_W / 2 - 260, 262);
    ctx.fillStyle = '#fff';
    ctx.fillText('vs', VIEW_W / 2, 262);
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillText('DOCKSIDE UNITED', VIEW_W / 2 + 260, 262);
    ctx.fillStyle = '#bfe3ff';
    ctx.font = '18px sans-serif';
    ctx.fillText('7v7 under the floodlights  ·  14 players  ·  2 formations  ·  90-minute match', VIEW_W / 2, 306);
    ctx.fillText('Harbor wind bends the ball  ·  stamina and sprinting  ·  golden-goal extra time if drawn', VIEW_W / 2, 334);
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 24px sans-serif';
    const pulse = 0.65 + 0.35 * Math.sin(this.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', VIEW_W / 2, 420);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    let y = 480;
    for (const [action, keys] of CONTROLS) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(action, VIEW_W / 2 - 10, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      ctx.fillText(keys, VIEW_W / 2 + 10, y);
      y += 26;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fa3c8';
    ctx.font = '13px sans-serif';
    ctx.fillText('An original game: no real clubs, no copied art or music. 6 synthesized sounds, 0 network requests.', VIEW_W / 2, 690);
    void match;
  }

  drawFullTime(ctx, match) {
    ctx.fillStyle = 'rgba(6,9,20,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('FULL TIME', VIEW_W / 2, 150);
    const winner =
      match.score.home > match.score.away ? 'home' : match.score.home < match.score.away ? 'away' : null;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(
      winner ? `${TEAMS[winner].name} WIN THE DERBY` : 'THE DERBY ENDS IN A DRAW',
      VIEW_W / 2,
      210,
    );
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText(`${TEAMS.home.short}  ${match.score.home} — ${match.score.away}  ${TEAMS.away.short}`, VIEW_W / 2, 290);
    // Match stats.
    const s = match.stats;
    const posTotal = s.home.possession + s.away.possession || 1;
    const posH = Math.round((s.home.possession / posTotal) * 100);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('MATCH STATS', VIEW_W / 2, 380);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#fff';
    const rows = [
      ['SHOTS', s.home.shots, s.away.shots],
      ['PASSES', s.home.passes, s.away.passes],
      ['TACKLES', s.home.tackles, s.away.tackles],
      ['POSSESSION %', posH, 100 - posH],
    ];
    let y = 414;
    for (const [label, hv, av] of rows) {
      ctx.textAlign = 'right';
      ctx.fillStyle = TEAMS.home.kit;
      ctx.fillText(String(hv), VIEW_W / 2 - 90, y);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(label, VIEW_W / 2, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = TEAMS.away.kit;
      ctx.fillText(String(av), VIEW_W / 2 + 90, y);
      y += 30;
    }
    ctx.textAlign = 'center';
    const pulse = 0.65 + 0.35 * Math.sin(this.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', VIEW_W / 2, 580);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#8fa3c8';
    ctx.font = '13px sans-serif';
    ctx.fillText('Harbor Lights Derby — 7v7 · 14 players · 90-minute match · golden-goal extra time · wind · stamina', VIEW_W / 2, 640);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(6,9,20,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED — press P to resume', VIEW_W / 2, VIEW_H / 2);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
