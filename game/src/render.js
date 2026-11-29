// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 arena is scaled to fit the window and centred. Fighters are
// drawn as articulated figures whose limbs follow their move state, so a
// jab, a kick and an uppercut each read at a glance.
import { FIELD, FIGHTER, FONT, MOVES, PALETTE, ROUND_SECONDS } from './config.js';
import { STATE_ATTACK, STATE_BLOCK, STATE_HIT, STATE_KO, STATE_WALK, STATE_WIN } from './fighter.js';
import { PHASE_FIGHT, PHASE_INTRO, PHASE_MATCH_END, PHASE_ROUND_END } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HP_BAR = { width: 520, height: 26 };
const METER_BAR = { width: 300, height: 10 };
const TITLE_BUTTON = { width: 300, height: 64, y: 470 };

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fontCache = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function label(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || '400'}`;
    if (!fontCache.has(key)) fontCache.set(key, `${weight || 400} ${size}px ${FONT}`);
    ctx.font = fontCache.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function drawArena() {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(640, 330, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 160, 0.25)';
    ctx.beginPath();
    ctx.arc(640, 330, 130, 0, Math.PI * 2);
    ctx.fill();
    // Mountains, two ridges.
    const ridge = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, FIELD.groundY);
      for (const [px, py] of points) ctx.lineTo(px, py);
      ctx.lineTo(1280, FIELD.groundY);
      ctx.closePath();
      ctx.fill();
    };
    ridge(PALETTE.mountainFar, [[180, 420], [360, 540], [520, 440], [700, 560], [900, 430], [1080, 550], [1280, 460]]);
    ridge(PALETTE.mountainNear, [[240, 500], [480, 580], [760, 500], [1020, 580], [1280, 520]]);
    // Torii pillars at the edges.
    for (const px of [58, 1222]) {
      ctx.fillStyle = PALETTE.pillar;
      ctx.fillRect(px - 14, 300, 28, FIELD.groundY - 300);
      ctx.fillStyle = PALETTE.pillarTrim;
      ctx.fillRect(px - 34, 288, 68, 16);
      ctx.fillRect(px - 26, 380, 52, 10);
    }
    // Ground.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundLine;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let x = 0; x < FIELD.width; x += 160) ctx.fillRect(x, FIELD.groundY + 30, 80, 3);
  }

  /** Draw one limb as a thick line from (x0,y0) to (x1,y1). */
  function limb(x0, y0, x1, y1, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  /** The fighter's pose for its current state, in the facing direction. */
  function poseFor(f) {
    const pose = {
      lean: 0, frontArm: 0.5, backArm: -0.4, frontLeg: 0.25, backLeg: -0.25,
      crouch: 0, armReach: 0, legReach: 0, armUp: false, lying: false, cheer: false,
      bob: Math.sin(f.idleTime * 3) * 2,
    };
    if (f.state === STATE_WALK) {
      const s = Math.sin(f.walkCycle);
      pose.frontLeg = 0.5 * s;
      pose.backLeg = -0.5 * s;
      pose.frontArm = 0.5 + 0.3 * s;
      pose.backArm = -0.4 - 0.3 * s;
    } else if (f.state === STATE_BLOCK) {
      pose.crouch = 10;
      pose.frontArm = 1.5;
      pose.backArm = 1.2;
      pose.lean = -0.15;
    } else if (f.state === STATE_ATTACK && f.move) {
      const m = MOVES[f.move];
      const p = Math.min(1, f.moveFrame / Math.max(1, m.startup));
      if (f.move === 'jab') { pose.armReach = 52 * p; pose.frontArm = 0.1; }
      else if (f.move === 'kick') { pose.legReach = 78 * p; pose.frontLeg = -1.2; pose.lean = 0.25; }
      else if (f.move === 'uppercut') { pose.armUp = true; pose.armReach = 40 * p; pose.crouch = 8; }
      else if (f.move === 'fireball') { pose.frontArm = 1.3; pose.backArm = 1.3; pose.lean = 0.2; }
    } else if (f.state === STATE_HIT) {
      pose.lean = -0.35;
      pose.frontArm = -1.2;
      pose.backArm = -1.0;
    } else if (f.state === STATE_KO) {
      pose.lying = true;
    } else if (f.state === STATE_WIN) {
      pose.cheer = true;
      pose.frontArm = -2.6;
      pose.backArm = -2.2;
    }
    return pose;
  }

  function drawFighter(f) {
    const c = f.colors;
    const dir = f.facing;
    const pose = poseFor(f);
    const cx = f.x;
    const feetY = f.y + FIGHTER.height;
    const hipY = feetY - 62 + pose.crouch;
    const shoulderY = hipY - 44 + pose.bob * 0.4;
    const headY = shoulderY - 26;
    ctx.save();
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 4, 46, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (pose.lying) {
      // Fallen flat: body along the ground, head to the facing side.
      const y0 = feetY - 16;
      ctx.fillStyle = c.dark;
      roundedRect(ctx, cx - 66, y0 - 14, 132, 28, 14);
      ctx.fill();
      ctx.fillStyle = c.skin;
      ctx.beginPath();
      ctx.arc(cx + dir * 78, y0 - 2, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.main;
      ctx.fillRect(cx + dir * 66, y0 - 14, 10, 8);
      ctx.restore();
      return;
    }
    // Legs.
    const hipX = cx;
    const frontFootX = cx + dir * (26 + Math.sin(pose.frontLeg) * 22 + pose.legReach);
    const backFootX = cx - dir * (24 + Math.sin(pose.backLeg) * 20);
    const frontKneeX = cx + dir * (14 + Math.sin(pose.frontLeg) * 10 + pose.legReach * 0.5);
    const backKneeX = cx - dir * (12 + Math.sin(pose.backLeg) * 8);
    limb(hipX, hipY, backKneeX, hipY + 28, 13, c.dark);
    limb(backKneeX, hipY + 28, backFootX, feetY, 13, c.dark);
    limb(hipX, hipY, frontKneeX, hipY + 28, 13, c.main);
    limb(frontKneeX, hipY + 28, frontFootX, feetY, 13, c.main);
    // Torso.
    const leanX = Math.sin(pose.lean) * 30;
    ctx.fillStyle = c.main;
    roundedRect(ctx, cx - 20 + leanX * 0.4, shoulderY, 40, hipY - shoulderY + 6, 12);
    ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.fillRect(cx - 20 + leanX * 0.4, hipY - 8, 40, 8); // belt
    ctx.fillStyle = c.accent;
    ctx.fillRect(cx - 4 + leanX * 0.4, hipY - 8, 8, 8); // belt knot
    // Head.
    const headX = cx + leanX;
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(headX, headY, 17, 0, Math.PI * 2);
    ctx.fill();
    // Hair / headband.
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.arc(headX, headY - 4, 17, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.accent;
    ctx.fillRect(headX - 17, headY - 8, 34, 5);
    // Eye on the facing side.
    ctx.fillStyle = '#1a1216';
    ctx.beginPath();
    ctx.arc(headX + dir * 7, headY - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Arms.
    const shoulderX = cx + leanX * 0.6;
    const reach = pose.armReach;
    const frontHandX = shoulderX + dir * (22 + Math.cos(pose.frontArm) * 18 + reach);
    const frontHandY = shoulderY + 16 + Math.sin(pose.frontArm) * 18 - (pose.armUp ? 34 : 0);
    const backHandX = shoulderX - dir * (16 + Math.cos(pose.backArm) * 14);
    const backHandY = shoulderY + 18 + Math.sin(pose.backArm) * 14;
    limb(shoulderX, shoulderY + 8, backHandX, backHandY, 11, c.dark);
    limb(shoulderX, shoulderY + 8, frontHandX, frontHandY, 11, c.main);
    // Gloves.
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(frontHandX, frontHandY, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(backHandX, backHandY, 9, 0, Math.PI * 2);
    ctx.fill();
    if (pose.cheer) {
      label('★', headX + dir * 10, headY - 34, 22, PALETTE.gold, 'center');
    }
    // Hit flash.
    if (f.attackFlash > 0) {
      ctx.fillStyle = 'rgba(255, 233, 168, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, shoulderY + 20, 70, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawProjectile(p) {
    const color = p.owner === 0 ? '#ffb03a' : '#7ef0e0';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.sign(p.vx) * p.radius, p.y);
    ctx.lineTo(p.x - Math.sign(p.vx) * (p.radius + 34), p.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function hpColor(hp) {
    return hp > 50 ? PALETTE.hpFull : hp > 25 ? PALETTE.hpMid : PALETTE.hpLow;
  }

  function drawHud(state) {
    const [a, b] = state.fighters;
    const y = 26;
    // Health bar backings.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    roundedRect(ctx, 28, y - 6, HP_BAR.width + 12, HP_BAR.height + 12, 8); ctx.fill();
    roundedRect(ctx, FIELD.width - 28 - HP_BAR.width - 12, y - 6, HP_BAR.width + 12, HP_BAR.height + 12, 8); ctx.fill();
    // P1 bar drains from the right edge.
    ctx.fillStyle = '#3a1520';
    ctx.fillRect(34, y, HP_BAR.width, HP_BAR.height);
    ctx.fillStyle = hpColor(a.hp);
    ctx.fillRect(34 + HP_BAR.width * (1 - a.hp / 100), y, HP_BAR.width * (a.hp / 100), HP_BAR.height);
    // P2 bar drains from the left edge.
    ctx.fillStyle = '#3a1520';
    ctx.fillRect(FIELD.width - 34 - HP_BAR.width, y, HP_BAR.width, HP_BAR.height);
    ctx.fillStyle = hpColor(b.hp);
    ctx.fillRect(FIELD.width - 34 - HP_BAR.width, y, HP_BAR.width * (b.hp / 100), HP_BAR.height);
    // Names + round pips.
    label('KIRA  ·  P1', 34, y - 12, 20, PALETTE.kira, 'left', 700);
    label('VOLT  ·  P2', FIELD.width - 34, y - 12, 20, PALETTE.volt, 'right', 700);
    for (let i = 0; i < 2; i += 1) {
      ctx.fillStyle = i < a.roundsWon ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(40 + i * 22, y + HP_BAR.height + 22, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i < b.roundsWon ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(FIELD.width - 40 - i * 22, y + HP_BAR.height + 22, 7, 0, Math.PI * 2); ctx.fill();
    }
    // Timer.
    const t = Math.max(0, Math.ceil(state.timer));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath(); ctx.arc(FIELD.width / 2, y + HP_BAR.height / 2, 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(FIELD.width / 2, y + HP_BAR.height / 2, 34, 0, Math.PI * 2); ctx.stroke();
    label(String(t), FIELD.width / 2, y + HP_BAR.height / 2 + 11, 30, PALETTE.text, 'center', 800);
    // Meter bars (bottom corners, clear of the footer line).
    const my = FIELD.height - 46;
    label('METER — fireball costs 30', 34, my - 8, 14, PALETTE.muted, 'left');
    label('METER — fireball costs 30', FIELD.width - 34, my - 8, 14, PALETTE.muted, 'right');
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(34, my, METER_BAR.width, METER_BAR.height);
    ctx.fillRect(FIELD.width - 34 - METER_BAR.width, my, METER_BAR.width, METER_BAR.height);
    ctx.fillStyle = PALETTE.meter;
    ctx.fillRect(34, my, METER_BAR.width * (a.meter / 100), METER_BAR.height);
    ctx.fillRect(FIELD.width - 34 - METER_BAR.width + METER_BAR.width * (1 - b.meter / 100), my, METER_BAR.width * (b.meter / 100), METER_BAR.height);
    // Controls footer (one line, clear of the meter bars).
    label('P1: A/D move · W jump · S block · F jab · G kick · H uppercut · J fireball    |    P2: ←/→ move · ↑ jump · ↓ block · , jab · . kick · / uppercut · Right Shift fireball', FIELD.width / 2, FIELD.height - 12, 13, PALETTE.muted, 'center');
  }

  function drawBanner(title, sub, big) {
    ctx.fillStyle = 'rgba(10, 6, 12, 0.45)';
    ctx.fillRect(0, 250, FIELD.width, 150);
    label(title, FIELD.width / 2, 330, big ? 84 : 64, PALETTE.gold, 'center', 900);
    if (sub) label(sub, FIELD.width / 2, 372, 24, PALETTE.text, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundedRect(ctx, x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    roundedRect(ctx, x, y, width, height, 14);
    ctx.stroke();
    label(title, FIELD.width / 2, y + 62, 52, PALETTE.gold, 'center', 900);
    lines.forEach((line, i) => {
      label(line.text, FIELD.width / 2, y + 108 + i * 32, line.size || 20, line.color || PALETTE.muted, 'center', line.weight);
    });
    if (prompt) label(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.gold, 'center');
  }

  function drawTitle(state, best) {
    // Title screen: fighters posed facing each other under the logo.
    const [a, b] = state.fighters;
    label('EMBER CLASH', FIELD.width / 2, 128, 84, PALETTE.gold, 'center', 900);
    label('a two-player fighting game', FIELD.width / 2, 168, 24, PALETTE.text, 'center');
    label('KIRA', a.x, a.y - 24, 26, PALETTE.kira, 'center', 800);
    label('VOLT', b.x, b.y - 24, 26, PALETTE.volt, 'center', 800);
    // Mode buttons (clickable; also keys 1 / 2).
    const { width: bw, height: bh, y: by } = TITLE_BUTTON;
    ctx.fillStyle = '#e5484d';
    roundedRect(ctx, FIELD.width / 2 - bw - 16, by, bw, bh, 10); ctx.fill();
    ctx.fillStyle = '#3fa7ff';
    roundedRect(ctx, FIELD.width / 2 + 16, by, bw, bh, 10); ctx.fill();
    label('1 · TWO PLAYERS', FIELD.width / 2 - bw / 2 - 16, by + 41, 24, '#ffffff', 'center', 700);
    label('2 · VS CPU', FIELD.width / 2 + bw / 2 + 16, by + 41, 24, '#ffffff', 'center', 700);
    label('P1: A/D move · W jump · S block · F jab · G kick · H uppercut · J fireball', FIELD.width / 2, 580, 18, PALETTE.text, 'center');
    label('P2: ←/→ move · ↑ jump · ↓ block · , jab · . kick · / uppercut · Right Shift fireball', FIELD.width / 2, 608, 18, PALETTE.text, 'center');
    label('First to 2 rounds wins the match · 60 second rounds · block by holding away', FIELD.width / 2, 648, 16, PALETTE.muted, 'center');
    if (best > 0) label(`Best match: ${best}`, FIELD.width / 2, 686, 16, PALETTE.muted, 'center');
  }

  function drawRangeGuide(state) {
    // Ground range markers for the moves shot: dashed lines from the
    // attacker's front foot out to the jab and kick reaches, with end ticks.
    const [a] = state.fighters;
    const front = a.x + a.facing * (FIGHTER.width / 2);
    const gy = FIELD.groundY + 16;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffb03a';
    ctx.beginPath();
    ctx.moveTo(front, gy);
    ctx.lineTo(front + a.facing * MOVES.jab.reach, gy);
    ctx.stroke();
    ctx.strokeStyle = '#7ef0e0';
    ctx.beginPath();
    ctx.moveTo(front, gy + 12);
    ctx.lineTo(front + a.facing * MOVES.kick.reach, gy + 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffb03a';
    ctx.beginPath();
    ctx.moveTo(front + a.facing * MOVES.jab.reach, gy - 6);
    ctx.lineTo(front + a.facing * MOVES.jab.reach, gy + 6);
    ctx.stroke();
    ctx.strokeStyle = '#7ef0e0';
    ctx.beginPath();
    ctx.moveTo(front + a.facing * MOVES.kick.reach, gy + 6);
    ctx.lineTo(front + a.facing * MOVES.kick.reach, gy + 18);
    ctx.stroke();
    label('JAB reach 84', front + a.facing * MOVES.jab.reach, gy - 14, 16, '#ffb03a', 'center', 700);
    label('KICK reach 138', front + a.facing * MOVES.kick.reach, gy + 34, 16, '#7ef0e0', 'center', 700);
    label('FIREBALL crosses the whole arena', FIELD.width / 2, 120, 18, PALETTE.text, 'center', 700);
    ctx.restore();
  }

  /** Paint one frame. `screen` is title/play/paused/over; `overlay` may be 'moves' for the range guide. */
  function draw(state, screen, best, overlay) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const sx = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const sy = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + sx * view.scale, view.y + sy * view.scale);
    drawArena();
    if (screen === SCREEN_TITLE) {
      for (const f of state.fighters) drawFighter(f);
      drawTitle(state, best);
      return;
    }
    drawHud(state);
    for (const p of state.projectiles) drawProjectile(p);
    for (const f of state.fighters) drawFighter(f);
    drawParticles(state.particles);
    if (overlay === 'moves') drawRangeGuide(state);
    if (state.phase === PHASE_INTRO) drawBanner(state.banner, state.bannerSub, false);
    else if (state.phase === PHASE_FIGHT && state.phaseTime < 0.7 && state.banner === 'FIGHT!') {
      drawBanner('FIGHT!', '', true);
    } else if (state.phase === PHASE_ROUND_END) drawBanner(state.banner, state.bannerSub, true);
    else if (state.phase === PHASE_MATCH_END) {
      drawBanner(state.banner, state.bannerSub, true);
      label('Press Space or click for a rematch', FIELD.width / 2, 420, 22, PALETTE.text, 'center');
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', [{ text: 'The fighters wait for you.' }], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const winner = state.fighters[state.matchWinner];
      drawPanel(`${winner ? winner.name : ''} wins the match`, [
        { text: `Rounds: KIRA ${state.fighters[0].roundsWon} — ${state.fighters[1].roundsWon} VOLT`, color: PALETTE.text },
        { text: 'Rematch or pick a new mode from the title screen.', size: 18 },
      ], 'Press Space for a rematch');
    }
  }

  /** Title-screen button hit test in 1280x720 logical coordinates. Returns '2p' | 'cpu' | null. */
  function titleButtonAt(x, y) {
    const { width: bw, height: bh, y: by } = TITLE_BUTTON;
    if (y >= by && y <= by + bh) {
      if (x >= FIELD.width / 2 - bw - 16 && x <= FIELD.width / 2 - 16) return '2p';
      if (x >= FIELD.width / 2 + 16 && x <= FIELD.width / 2 + bw + 16) return 'cpu';
    }
    return null;
  }

  /** Convert a canvas-pixel point to logical 1280x720 coordinates. */
  function toLogical(px, py) {
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, titleButtonAt, toLogical };
}
