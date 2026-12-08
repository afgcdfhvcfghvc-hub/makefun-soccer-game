// Match: the state machine, the 90-minute clock, goals, restarts and stats.
// States: title → kickoff → play → goal (celebration) → kickoff … → fulltime.
// A draw at 90:00 goes to golden-goal extra time; the next goal wins.

import {
  EXTRA_MINUTES,
  EXTRA_SECONDS,
  GOAL_DEPTH,
  MATCH_MINUTES,
  MATCH_SECONDS,
  PITCH,
  TEAMS,
  WINDS,
} from './config.js';
import { Ball, goalLineY, goalMouthTop, goalMouthBottom } from './physics.js';
import { Player, aiStep, attackGoalX, pickControlled } from './ai.js';

export class Match {
  constructor(sound) {
    this.sound = sound;
    this.ball = new Ball();
    this.players = [];
    for (const team of ['home', 'away']) {
      for (let i = 0; i < 7; i++) this.players.push(new Player(team, i));
    }
    this.state = 'title'; // title | kickoff | play | goal | halftime | fulltime | paused
    this.prevState = 'play';
    this.score = { home: 0, away: 0 };
    this.minute = 0; // match minutes elapsed (float)
    this.clockSeconds = 0; // real seconds of play elapsed
    this.half = 1;
    this.extraTime = false;
    this.windIndex = 0;
    this.lastScorer = null;
    this.banner = null; // { text, sub, until }
    this.bannerTimer = 0;
    this.kickoffTimer = 0;
    this.kickoffTeam = 'home';
    this.stats = {
      home: { shots: 0, passes: 0, tackles: 0, possession: 0 },
      away: { shots: 0, passes: 0, tackles: 0, possession: 0 },
    };
    this.cheerTimer = 0;
    this.controlled = null;
    this.paused = false;
    this.tackleBanTimer = 0; // no tackles just after a kick-off / restart
    this.resetPositions('home');
  }

  get wind() {
    return WINDS[this.windIndex];
  }

  clockText() {
    const m = Math.min(this.extraTime ? MATCH_MINUTES + EXTRA_MINUTES : MATCH_MINUTES, Math.floor(this.minute));
    const s = Math.floor((this.minute - Math.floor(this.minute)) * 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  halfText() {
    if (this.extraTime) return 'EXTRA TIME · GOLDEN GOAL';
    return this.half === 1 ? '1ST HALF' : '2ND HALF';
  }

  resetPositions(kickoffTeam) {
    for (const p of this.players) {
      const base = p.homeBase();
      p.x = base.x;
      p.y = base.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = Math.min(100, p.stamina + 25);
    }
    // Ball at the centre spot; the kickoff team's forward takes it.
    this.ball.reset(PITCH.x + PITCH.w / 2, goalLineY());
    const fw = this.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    fw.x = PITCH.x + PITCH.w / 2 - (kickoffTeam === 'home' ? 26 : -26);
    fw.y = goalLineY();
    this.ball.owner = fw;
    fw.hasBall = true;
    this.ball.lastTouch = kickoffTeam;
    this.ball.noCatchPlayer = null;
    this.ball.noCatchTimer = 0;
    this.tackleBanTimer = 1.6; // let the kick-off team settle before anyone tackles
    this.controlled = pickControlled(this.players, this.ball);
  }

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.minute = 0;
    this.clockSeconds = 0;
    this.half = 1;
    this.extraTime = false;
    this.windIndex = 0;
    this.stats = {
      home: { shots: 0, passes: 0, tackles: 0, possession: 0 },
      away: { shots: 0, passes: 0, tackles: 0, possession: 0 },
    };
    this.kickoffTeam = 'home';
    this.resetPositions('home');
    this.state = 'kickoff';
    this.kickoffTimer = 1.6;
    this.setBanner('KICK-OFF', 'Harbor Lights FC vs Dockside United — the derby under the lights', 1.6);
    this.sound.whistle(2);
  }

  setBanner(text, sub, seconds) {
    this.banner = { text, sub };
    this.bannerTimer = seconds;
  }

  goalScored(team) {
    this.score[team]++;
    this.lastScorer = team;
    this.state = 'goal';
    this.bannerTimer = 3.0;
    const scorer = this.ball.lastTouchPlayer;
    this.setBanner(
      `GOAL! ${TEAMS[team].name}`,
      scorer ? `${scorer.name} scores — ${this.score.home} : ${this.score.away}` : `${this.score.home} : ${this.score.away}`,
      3.0,
    );
    this.cheerTimer = 2.2;
    this.sound.cheer();
    this.sound.horn();
    this.sound.whistle(1);
    this.kickoffTeam = team === 'home' ? 'away' : 'home';
    if (this.extraTime) {
      // Golden goal: the match ends on the next goal.
      this.endMatch(`GOLDEN GOAL — ${TEAMS[team].name} WIN THE DERBY`);
    }
  }

  endMatch(reason) {
    this.state = 'fulltime';
    this.setBanner('FULL TIME', reason, 999);
    this.sound.whistle(3);
  }

  /** A restart after the ball leaves play. `event` comes from physics. */
  handleOutEvent(event) {
    const cy = goalLineY();
    const top = PITCH.y;
    const bottom = PITCH.y + PITCH.h;
    const left = PITCH.x;
    const right = PITCH.x + PITCH.w;
    const give = (team, x, y, note) => {
      this.ball.reset(x, y);
      this.ball.lastTouch = team;
      const taker = this.players
        .filter((p) => p.team === team && p.role !== 'GK')
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      taker.x = x + (team === 'home' ? -22 : 22);
      taker.y = Math.max(top + 20, Math.min(bottom - 20, y));
      this.ball.owner = taker;
      taker.hasBall = true;
      this.setBanner(note, '', 1.4);
      this.tackleBanTimer = 1.0; // let the taker settle before anyone tackles
      this.sound.whistle(1);
    };
    const cornerY = this.ball.y < cy ? top + 26 : bottom - 26;
    switch (event) {
      case 'corner-home':
        give('home', right - 30, cornerY, 'CORNER — HARBOR LIGHTS');
        break;
      case 'corner-away':
        give('away', left + 30, cornerY, 'CORNER — DOCKSIDE UTD');
        break;
      case 'goalkick-home':
        give('home', left + 150, cy, 'GOAL KICK — HARBOR LIGHTS');
        break;
      case 'goalkick-away':
        give('away', right - 150, cy, 'GOAL KICK — DOCKSIDE UTD');
        break;
      case 'throwin-home':
        give('home', this.ball.x, this.ball.y, 'THROW-IN — HARBOR LIGHTS');
        break;
      case 'throwin-away':
        give('away', this.ball.x, this.ball.y, 'THROW-IN — DOCKSIDE UTD');
        break;
      default:
        break;
    }
    this.controlled = pickControlled(this.players, this.ball);
  }

  /** Pass from `player` toward the best teammate in the aim direction. */
  doPass(player, aimX, aimY) {
    const mates = this.players.filter((p) => p.team === player.team && p !== player && p.role !== 'GK');
    if (mates.length === 0) return;
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      const ax = aimX - player.x;
      const ay = aimY - player.y;
      const ad = Math.hypot(ax, ay) || 1;
      const align = (dx * ax + dy * ay) / (d * ad); // 1 = straight at the aim
      const score = align * 2 - d / 900 + (m.role === 'FW' ? 0.15 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    if (!best) return;
    const lead = 0.28;
    const tx = best.x + best.vx * lead;
    const ty = best.y + best.vy * lead;
    this.releaseBall(player);
    this.ball.strike(tx, ty, 520, 60);
    this.ball.noCatchPlayer = player; // the passer cannot instantly re-catch it
    this.ball.noCatchTimer = 0.45;
    this.ball.lastTouch = player.team;
    this.ball.lastTouchPlayer = player;
    this.stats[player.team].passes++;
    this.sound.kick(0.7);
  }

  /** Shoot at the opponent's goal from `player`. */
  doShoot(player) {
    const gx = attackGoalX(player.team);
    const spread = goalMouthBottom() - goalMouthTop();
    const aimY = goalLineY() + (Math.random() - 0.5) * spread * 0.72;
    const d = Math.hypot(gx - player.x, aimY - player.y);
    const power = Math.min(1, 0.55 + d / 900);
    this.releaseBall(player);
    this.ball.strike(gx, aimY, 700 + power * 220, 130 + power * 90);
    this.ball.noCatchPlayer = player; // the shooter cannot instantly re-catch it
    this.ball.noCatchTimer = 0.45;
    this.ball.lastTouch = player.team;
    this.ball.lastTouchPlayer = player;
    this.stats[player.team].shots++;
    this.sound.kick(1);
  }

  /** Tackle: if `tackler` is close to the carrier, win the ball. */
  doTackle(tackler, carrier) {
    if (this.tackleBanTimer > 0) return; // no tackles just after a kick-off
    if (!carrier || carrier.team === tackler.team) return;
    const d = Math.hypot(tackler.x - carrier.x, tackler.y - carrier.y);
    if (d > 40) return;
    this.stats[tackler.team].tackles++;
    const win = Math.random() < 0.62;
    if (win) {
      this.releaseBall(carrier);
      this.ball.owner = tackler;
      tackler.hasBall = true;
      this.ball.lastTouch = tackler.team;
      this.ball.lastTouchPlayer = tackler;
      this.ball.vx = tackler.vx * 0.5;
      this.ball.vy = tackler.vy * 0.5;
      this.sound.kick(0.5);
      if (tackler.team === 'home') this.controlled = tackler;
    } else {
      // A mistimed tackle: the carrier bursts past.
      carrier.vx += (carrier.x - tackler.x) * 2.2;
      carrier.vy += (carrier.y - tackler.y) * 2.2;
    }
  }

  releaseBall(player) {
    if (this.ball.owner === player) this.ball.owner = null;
    player.hasBall = false;
  }

  /** Advance the match one frame. `input` drives the controlled player. */
  update(dt, input) {
    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    if (this.cheerTimer > 0) this.cheerTimer -= dt;
    if (this.state === 'paused') return;

    if (this.state === 'title' || this.state === 'fulltime') {
      // Idle animation behind the screens: players hold formation, ball rests.
      for (const p of this.players) {
        const base = p.homeBase();
        p.steer(base.x, base.y, 60, dt);
        p.move(dt);
      }
      return;
    }

    if (this.state === 'kickoff') {
      this.kickoffTimer -= dt;
      if (this.kickoffTimer <= 0) this.state = 'play';
      return;
    }

    if (this.state === 'goal') {
      // Celebration: players drift, then kick off again (or end on golden goal).
      if (this.bannerTimer <= 0) {
        this.resetPositions(this.kickoffTeam);
        this.state = 'kickoff';
        this.kickoffTimer = 1.4;
      }
      for (const p of this.players) {
        p.steer(p.homeBase().x, p.homeBase().y, 70, dt);
        p.move(dt);
      }
      return;
    }

    // --- state: play ---
    this.clockSeconds += dt;
    if (this.extraTime) {
      // Extra time counts up from 90:00: 15 golden-goal minutes in 40 seconds.
      this.minute = MATCH_MINUTES + (this.clockSeconds / EXTRA_SECONDS) * EXTRA_MINUTES;
    } else {
      this.minute = (this.clockSeconds / MATCH_SECONDS) * MATCH_MINUTES;
    }

    // Half time at 45:00, wind shifts, kick off again.
    if (!this.extraTime && this.half === 1 && this.minute >= 45) {
      this.half = 2;
      this.windIndex = 1;
      this.state = 'halftime';
      this.bannerTimer = 2.6;
      this.setBanner('HALF TIME', `${TEAMS.home.name} ${this.score.home} — ${this.score.away} ${TEAMS.away.name} · wind shifts`, 2.6);
      this.sound.whistle(2);
      this.kickoffTeam = 'away';
      this.resetPositions('away');
      this.state = 'kickoff';
      this.kickoffTimer = 2.0;
    }

    // Full time: draw goes to golden-goal extra time, otherwise the match ends.
    const limit = this.extraTime ? MATCH_MINUTES + EXTRA_MINUTES : MATCH_MINUTES;
    if (this.minute >= limit) {
      if (!this.extraTime && this.score.home === this.score.away) {
        this.extraTime = true;
        this.clockSeconds = 0;
        this.state = 'kickoff';
        this.kickoffTimer = 2.0;
        this.kickoffTeam = 'home';
        this.resetPositions('home');
        this.setBanner('EXTRA TIME — GOLDEN GOAL', 'Next goal wins the derby', 2.6);
        this.sound.whistle(2);
      } else if (this.extraTime) {
        const winner = this.score.home > this.score.away ? 'home' : this.score.home < this.score.away ? 'away' : null;
        this.endMatch(
          winner
            ? `${TEAMS[winner].name} WIN ${this.score.home} — ${this.score.away}`
            : `DRAW ${this.score.home} — ${this.score.away} AFTER EXTRA TIME`,
        );
      } else {
        const winner = this.score.home > this.score.away ? 'home' : 'away';
        this.endMatch(`${TEAMS[winner].name} WIN THE DERBY ${this.score.home} — ${this.score.away}`);
      }
      return;
    }

    // Possession stat: whoever owns the ball.
    if (this.ball.owner) this.stats[this.ball.owner.team].possession += dt;

    // --- controlled player ---
    if (this.controlled && this.controlled.team === 'home') {
      const c = this.controlled;
      const mv = input.moveVector();
      const sprint = input.sprinting() && c.stamina > 1;
      c.steer(c.x + mv.x * 60, c.y + mv.y * 60, c.speedNow(sprint), dt);
      c.drainStamina(dt, sprint);
      if (c.hasBall) {
        if (input.wasPressed('x') || input.mousePressed) {
          const ax = input.mousePressed ? input.mouse.x : c.x + mv.x * 200 + (mv.x === 0 && mv.y === 0 ? 200 : 0);
          const ay = input.mousePressed ? input.mouse.y : c.y + mv.y * 200;
          this.doPass(c, ax, ay);
        } else if (input.wasPressed(' ') || input.mouseRightPressed) {
          this.doShoot(c);
        }
      } else if (input.wasPressed('c') && this.ball.owner && this.ball.owner.team === 'away') {
        if (c.tackleTimer <= 0) {
          c.tackleTimer = 1.4;
          this.doTackle(c, this.ball.owner);
        }
      }
    }

    // --- AI for everyone else ---
    const world = {
      ball: this.ball,
      players: this.players,
      controlled: this.controlled,
      requestShoot: (p) => this.doShoot(p),
      requestPass: (p) => {
        const gx = attackGoalX(p.team);
        this.doPass(p, gx, goalLineY() + (Math.random() - 0.5) * 200);
      },
      requestTackle: (p, carrier) => this.doTackle(p, carrier),
    };
    for (const p of this.players) {
      if (p === this.controlled) continue;
      aiStep(p, world, dt);
      p.drainStamina(dt, false);
    }

    // Switch control to the home player nearest the ball when it changes hands.
    if (this.ball.owner && this.ball.owner.team === 'home' && this.ball.owner !== this.controlled) {
      this.controlled = this.ball.owner;
    } else if (!this.ball.owner) {
      const next = pickControlled(this.players, this.ball);
      if (next !== this.controlled) this.controlled = next;
    }

    // --- move players, resolve player-player bumps ---
    for (const p of this.players) p.move(dt);
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.radius + b.radius - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }

    // --- ball ---
    const prevOwner = this.ball.owner;
    if (this.ball.owner) {
      const o = this.ball.owner;
      this.ball.x = o.x + (o.vx * 0.09 || 0);
      this.ball.y = o.y + (o.vy * 0.09 || 0);
      this.ball.x = Math.max(PITCH.x + 4, Math.min(PITCH.x + PITCH.w - 4, this.ball.x));
      this.ball.y = Math.max(PITCH.y + 4, Math.min(PITCH.y + PITCH.h - 4, this.ball.y));
      // A carrier moving fast dribbles the ball a step ahead.
      this.ball.vx = o.vx;
      this.ball.vy = o.vy;
    } else {
      const event = this.ball.update(dt, this.wind, () => this.sound.bounce());
      if (event === 'post') {
        // Post hit: keep playing.
      } else if (event === 'goal-home' || event === 'goal-away') {
        this.goalScored(event === 'goal-home' ? 'home' : 'away');
        return;
      } else if (event) {
        this.handleOutEvent(event);
        return;
      }
      // Loose ball: the first player to reach it takes it (not the player
      // who just passed or shot it, while their no-catch window runs).
      for (const p of this.players) {
        if (p === this.ball.noCatchPlayer && this.ball.noCatchTimer > 0) continue;
        const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
        if (d < p.radius + 9 && this.ball.speed() < 620) {
          this.ball.owner = p;
          p.hasBall = true;
          this.ball.lastTouch = p.team;
          this.ball.lastTouchPlayer = p;
          this.ball.vx = 0;
          this.ball.vy = 0;
          this.ball.z = 0;
          this.ball.vz = 0;
          if (p.team === 'home') this.controlled = p;
          break;
        }
      }
    }
    if (prevOwner && !this.ball.owner) prevOwner.hasBall = false;
  }
}
