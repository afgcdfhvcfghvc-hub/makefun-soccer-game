// AI: the players. One home outfield player is user-controlled (the one
// nearest the ball, switching automatically); teammates hold their formation
// and support, opponents press, mark and shoot, goalkeepers guard the line.

import { BALL, FORMATIONS, PITCH, PLAYER, PLAYER_NAMES, PLAYER_NUMBERS, TEAMS } from './config.js';
import { goalLineY, goalMouthTop, goalMouthBottom } from './physics.js';

export class Player {
  constructor(team, index) {
    this.team = team;
    this.index = index;
    this.role = FORMATIONS[team][index].role;
    this.name = PLAYER_NAMES[team][index];
    this.number = PLAYER_NUMBERS[team][index];
    this.radius = PLAYER.radius;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.stamina = PLAYER.staminaMax;
    this.tackleTimer = 0;
    this.decisionTimer = Math.random() * 0.5;
    this.target = { x: 0, y: 0 };
    this.hasBall = false;
    this.sprinting = false;
    this.kit = TEAMS[team].kit;
  }

  homeBase() {
    const slot = FORMATIONS[this.team][this.index];
    return {
      x: PITCH.x + slot.x * PITCH.w,
      y: PITCH.y + slot.y * PITCH.h,
    };
  }

  /** Steer toward a point at up to `speed`, with acceleration. */
  steer(tx, ty, speed, dt) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      this.vx *= Math.pow(0.0001, dt);
      this.vy *= Math.pow(0.0001, dt);
      return;
    }
    const want = Math.min(speed, d * 6);
    this.vx += ((dx / d) * want - this.vx) * Math.min(1, PLAYER.accel * dt / want + 0.35);
    this.vy += ((dy / d) * want - this.vy) * Math.min(1, PLAYER.accel * dt / want + 0.35);
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > speed) {
      this.vx = (this.vx / sp) * speed;
      this.vy = (this.vy / sp) * speed;
    }
  }

  move(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Stay on the pitch (goalkeepers may step a little behind the line).
    const pad = this.role === 'GK' ? 30 : 4;
    this.x = Math.max(PITCH.x - pad, Math.min(PITCH.x + PITCH.w + pad, this.x));
    this.y = Math.max(PITCH.y + 2, Math.min(PITCH.y + PITCH.h - 2, this.y));
    if (this.tackleTimer > 0) this.tackleTimer -= dt;
  }

  drainStamina(dt, sprinting) {
    this.sprinting = sprinting;
    if (sprinting && Math.hypot(this.vx, this.vy) > 60) {
      this.stamina = Math.max(0, this.stamina - PLAYER.sprintDrain * dt);
    } else {
      this.stamina = Math.min(PLAYER.staminaMax, this.stamina + PLAYER.staminaRegen * dt);
    }
  }

  speedNow(sprinting) {
    const tired = 0.72 + 0.28 * (this.stamina / PLAYER.staminaMax);
    return (sprinting && this.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.baseSpeed) * tired;
  }
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Where a player should stand: formation slot pulled toward the ball. */
export function formationTarget(player, ball, pull = 0.32) {
  const base = player.homeBase();
  const cx = PITCH.x + PITCH.w / 2;
  const cy = goalLineY();
  const t = pull;
  return {
    x: base.x + (ball.x - cx) * t * (player.role === 'GK' ? 0.12 : 1),
    y: base.y + (ball.y - cy) * t * (player.role === 'GK' ? 0.10 : 1),
  };
}

/** The goal the given team attacks. */
export function attackGoalX(team) {
  return team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

export function ownGoalX(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

/**
 * One AI decision step for a non-controlled player.
 * `world` carries { ball, players, controlled, rng }.
 */
export function aiStep(player, world, dt) {
  const { ball, players } = world;
  player.decisionTimer -= dt;
  const myGoalX = ownGoalX(player.team);
  const theirGoalX = attackGoalX(player.team);
  const goalY = goalLineY();

  if (player.role === 'GK') {
    goalkeeperStep(player, ball, myGoalX, dt);
    return;
  }

  const carrier = ball.owner;
  const iHaveIt = carrier === player;

  if (iHaveIt) {
    // With the ball: dribble toward goal, pass if pressed, shoot if close.
    const dGoal = Math.hypot(theirGoalX - ball.x, goalY - ball.y);
    const pressers = players.filter(
      (p) => p.team !== player.team && p.role !== 'GK' && dist(p, ball) < 90,
    );
    if (dGoal < 270 && player.decisionTimer <= 0) {
      player.decisionTimer = 0.9 + Math.random() * 0.5;
      world.requestShoot(player);
      return;
    }
    if (pressers.length >= 2 && player.decisionTimer <= 0) {
      player.decisionTimer = 0.8 + Math.random() * 0.6;
      world.requestPass(player);
      return;
    }
    // Dribble: head for goal, veering away from the nearest presser.
    let tx = theirGoalX;
    let ty = goalY + (Math.random() - 0.5) * 120;
    const near = pressers[0];
    if (near) {
      ty += (ball.y < near.y ? -1 : 1) * 90;
      tx = ball.x + (theirGoalX > ball.x ? 60 : -60);
    }
    player.steer(tx, ty, player.speedNow(false), dt);
    return;
  }

  if (carrier && carrier.team === player.team) {
    // Teammate has it: spread out, offer a passing lane ahead of the ball.
    const base = formationTarget(player, ball, 0.42);
    const ahead = carrier.team === 'home' ? 1 : -1;
    const tx = base.x + ahead * 70 + (player.index % 2 === 0 ? 40 : -40);
    player.steer(tx, base.y, player.speedNow(false), dt);
    return;
  }

  if (carrier && carrier.team !== player.team) {
    // Opponents have it: the two nearest press, the rest mark and cover.
    const foes = players.filter((p) => p.team === player.team && p.role !== 'GK');
    const sorted = [...foes].sort((a, b) => dist(a, ball) - dist(b, ball));
    const rank = sorted.indexOf(player);
    if (rank === 0) {
      player.steer(ball.x, ball.y, player.speedNow(true), dt);
      if (dist(player, ball) < 34 && player.tackleTimer <= 0) {
        player.tackleTimer = PLAYER.tackleCooldown;
        world.requestTackle(player, carrier);
      }
      return;
    }
    if (rank === 1) {
      // Second presser cuts off the lane to goal.
      const mx = (ball.x + theirGoalX) / 2;
      player.steer(mx, ball.y + (player.index % 2 ? 60 : -60), player.speedNow(false), dt);
      return;
    }
    // The rest fall back to goal-side positions.
    const base = formationTarget(player, ball, 0.3);
    const gx = myGoalX + (player.team === 'home' ? 90 : -90);
    player.steer((base.x + gx) / 2, base.y, player.speedNow(false), dt);
    return;
  }

  // Loose ball: the nearest outfield player on each side chases it.
  const chasers = players
    .filter((p) => p.team === player.team && p.role !== 'GK')
    .sort((a, b) => dist(a, ball) - dist(b, ball));
  if (chasers[0] === player) {
    player.steer(ball.x, ball.y, player.speedNow(true), dt);
  } else {
    const base = formationTarget(player, ball, 0.3);
    player.steer(base.x, base.y, player.speedNow(false), dt);
  }
}

function goalkeeperStep(gk, ball, myGoalX, dt) {
  const cy = goalLineY();
  const ballComing = (gk.team === 'home' ? ball.vx < -60 : ball.vx > 60) && Math.abs(ball.x - myGoalX) < 320;
  const gx = myGoalX + (gk.team === 'home' ? 26 : -26);
  if (ballComing || Math.abs(ball.x - myGoalX) < 200) {
    // Track the ball along the line, staying goal-side.
    const t = Math.max(0, Math.min(1, (ball.y - goalMouthTop()) / (goalMouthBottom() - goalMouthTop())));
    const ty = goalMouthTop() + t * (goalMouthBottom() - goalMouthTop());
    gk.steer(gx, cy + (ty - cy) * 0.85, PLAYER.baseSpeed * 1.05, dt);
  } else {
    gk.steer(gx, cy + (ball.y - cy) * 0.12, PLAYER.baseSpeed * 0.8, dt);
  }
}

/** Pick the controlled home player: nearest outfield player to the ball. */
export function pickControlled(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p, ball) + (ball.owner === p ? -1000 : 0);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
