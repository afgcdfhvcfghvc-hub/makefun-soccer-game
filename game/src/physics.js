// Physics: the ball's motion, friction, harbor wind, goal-post bounces,
// goal detection and out-of-bounds restarts. No fouls, no offside —
// only what this module can do correctly.

import { BALL, GOAL_MOUTH, GOAL_DEPTH, PITCH } from './config.js';

export function goalLineY() {
  return PITCH.y + PITCH.h / 2;
}

export function goalMouthTop() {
  return goalLineY() - GOAL_MOUTH / 2;
}

export function goalMouthBottom() {
  return goalLineY() + GOAL_MOUTH / 2;
}

export class Ball {
  constructor() {
    this.reset(PITCH.x + PITCH.w / 2, goalLineY());
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.z = 0; // visual height of a struck ball (arc), in px
    this.vz = 0;
    this.lastTouch = null; // 'home' | 'away' | null
    this.lastTouchPlayer = null;
    this.spin = 0;
    this.noCatchPlayer = null; // the passer/shooter, who may not re-catch at once
    this.noCatchTimer = 0;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  /** Strike the ball toward (tx, ty) at a given speed, with a little lift. */
  strike(tx, ty, speed, lift = 0) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const len = Math.hypot(dx, dy) || 1;
    const s = Math.min(speed, BALL.maxSpeed);
    this.vx = (dx / len) * s;
    this.vy = (dy / len) * s;
    this.vz = lift;
    this.spin = (Math.random() - 0.5) * 6;
  }

  /**
   * Advance the ball one step. Returns an event string or null:
   * 'goal-home' | 'goal-away' | 'corner-home' | 'corner-away' |
   * 'goalkick-home' | 'goalkick-away' | 'throwin-home' | 'throwin-away' | 'post'
   */
  update(dt, wind, onBounce) {
    // Wind pushes the ball; friction slows it.
    this.vx += wind.ax * dt;
    this.vy += wind.ay * dt;
    const damp = Math.pow(BALL.friction, dt);
    this.vx *= damp;
    this.vy *= damp;
    if (Math.abs(this.vx) < 1.5) this.vx = 0;
    if (Math.abs(this.vy) < 1.5) this.vy = 0;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Visual arc: lift rises, gravity brings it back to the grass.
    if (this.z > 0 || this.vz > 0) {
      this.z += this.vz * dt;
      this.vz -= 520 * dt;
      if (this.z <= 0) {
        this.z = 0;
        if (Math.abs(this.vz) > 120) {
          this.vz = -this.vz * 0.32;
          if (onBounce) onBounce();
        } else {
          this.vz = 0;
        }
      }
    }
    this.spin += this.speed() * dt * 0.02;

    const top = PITCH.y;
    const bottom = PITCH.y + PITCH.h;
    const left = PITCH.x;
    const right = PITCH.x + PITCH.w;
    const inMouth = this.y > goalMouthTop() && this.y < goalMouthBottom();

    // Goal posts: two small circles at each mouth corner; the ball bounces off.
    for (const px of [left, right]) {
      for (const py of [goalMouthTop(), goalMouthBottom()]) {
        const dx = this.x - px;
        const dy = this.y - py;
        const d = Math.hypot(dx, dy);
        const min = BALL.radius + 5;
        if (d > 0.01 && d < min) {
          const nx = dx / d;
          const ny = dy / d;
          const dot = this.vx * nx + this.vy * ny;
          if (dot < 0) {
            this.vx -= 2 * dot * nx;
            this.vy -= 2 * dot * ny;
            this.vx *= 0.72;
            this.vy *= 0.72;
            this.x = px + nx * min;
            this.y = py + ny * min;
            if (onBounce) onBounce();
            return 'post';
          }
        }
      }
    }

    // Goal: crosses the goal line inside the mouth (either end).
    if (this.x < left - GOAL_DEPTH * 0.4 && inMouth) return 'goal-away'; // home's goal, away scores
    if (this.x > right + GOAL_DEPTH * 0.4 && inMouth) return 'goal-home';

    // Behind the goal line but outside the mouth: corner or goal kick.
    if (this.x < left - 4 || this.x > right + 4) {
      const crossedLeft = this.x < left;
      const attacking = crossedLeft ? 'away' : 'home'; // team attacking that end
      const last = this.lastTouch;
      if (last === attacking) return crossedLeft ? 'goalkick-away' : 'goalkick-home';
      return crossedLeft ? 'corner-home' : 'corner-away';
    }

    // Touchlines: throw-in for the team that did not touch it last.
    if (this.y < top + 2 || this.y > bottom - 2) {
      this.y = Math.max(top + BALL.radius + 1, Math.min(bottom - BALL.radius - 1, this.y));
      this.vy *= -0.25;
      return this.lastTouch === 'home' ? 'throwin-away' : 'throwin-home';
    }

    // Keep the ball inside the goal frame while it is behind the line.
    if (this.x < left) this.x = Math.max(left - GOAL_DEPTH, this.x);
    if (this.x > right) this.x = Math.min(right + GOAL_DEPTH, this.x);
    return null;
  }
}
