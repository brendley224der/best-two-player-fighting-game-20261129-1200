// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 arena is scaled to fit the window and centred. Fighters are
// drawn as articulated figures whose limbs follow their move state, so a
// jab, a kick and an uppercut each read at a glance. Every position below
// comes from the layout constants at the top, so the picture is tuned in
// one place.
import { FIELD, FIGHTER, FONT, MOVES, PALETTE } from './config.js';
import { STATE_ATTACK, STATE_BLOCK, STATE_HIT, STATE_KO, STATE_WALK, STATE_WIN } from './fighter.js';
import { PHASE_FIGHT, PHASE_INTRO, PHASE_MATCH_END, PHASE_ROUND_END } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Layout of the HUD: health bars, timer ring, meter bars, footer. */
const HUD = {
  top: 26,
  hpWidth: 520,
  hpHeight: 26,
  hpInset: 34,
  pipY: 22,
  pipGap: 22,
  pipR: 7,
  timerR: 34,
  meterWidth: 300,
  meterHeight: 10,
  meterY: FIELD.height - 46,
  footerY: FIELD.height - 12,
};

/** Layout of the title screen: logo, buttons, control lines. */
const TITLE = {
  logoY: 128,
  taglineY: 168,
  buttonWidth: 300,
  buttonHeight: 64,
  buttonTop: 470,
  controlsY: 580,
  controlsY2: 608,
  rulesY: 648,
  bestY: 686,
};

/** Layout of the arena backdrop: sun, ridges, pillars, ground seam. */
const ARENA = {
  sunX: 640,
  sunY: 330,
  sunR: 92,
  haloR: 130,
  pillars: [58, 1222],
  pillarTop: 300,
  pillarW: 28,
  trimW: 68,
  trimH: 16,
  bandY: 380,
  bandW: 52,
  bandH: 10,
  plankGap: 160,
  plankW: 80,
  plankH: 3,
  plankY: 30,
};

/** Body proportions of a fighter, in pixels. */
const BODY = {
  halfWidth: 20,
  torsoTop: 44,
  hipDrop: 62,
  headR: 17,
  headDrop: 26,
  hairDrop: 4,
  bandH: 5,
  eyeR: 2.4,
  legW: 13,
  armW: 11,
  gloveR: 9,
  shadowRX: 46,
  shadowRY: 8,
};

/** A rectangle with rounded corners, as a path. */
function roundBox(ctx, x, y, w, h, r) {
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

  function writeText(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || '400'}`;
    if (!fontCache.has(key)) fontCache.set(key, `${weight || 400} ${size}px ${FONT}`);
    ctx.font = fontCache.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  /** A limb drawn as one thick round-capped line. */
  function limb(x0, y0, x1, y1, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  function drawArena() {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun with a soft halo.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(ARENA.sunX, ARENA.sunY, ARENA.sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 160, 0.25)';
    ctx.beginPath();
    ctx.arc(ARENA.sunX, ARENA.sunY, ARENA.haloR, 0, Math.PI * 2);
    ctx.fill();
    // Two mountain ridges.
    const ridges = [
      [PALETTE.mountainFar, [[180, 420], [360, 540], [520, 440], [700, 560], [900, 430], [1080, 550], [1280, 460]]],
      [PALETTE.mountainNear, [[240, 500], [480, 580], [760, 500], [1020, 580], [1280, 520]]],
    ];
    for (const [color, points] of ridges) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, FIELD.groundY);
      for (const [px, py] of points) ctx.lineTo(px, py);
      ctx.lineTo(FIELD.width, FIELD.groundY);
      ctx.closePath();
      ctx.fill();
    }
    // Torii pillars at the edges.
    for (const px of ARENA.pillars) {
      const half = ARENA.pillarW / 2;
      ctx.fillStyle = PALETTE.pillar;
      ctx.fillRect(px - half, ARENA.pillarTop, ARENA.pillarW, FIELD.groundY - ARENA.pillarTop);
      ctx.fillStyle = PALETTE.pillarTrim;
      ctx.fillRect(px - ARENA.trimW / 2, ARENA.pillarTop - 12, ARENA.trimW, ARENA.trimH);
      ctx.fillRect(px - ARENA.bandW / 2, ARENA.bandY, ARENA.bandW, ARENA.bandH);
    }
    // Ground with a seam and planks.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundLine;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let x = 0; x < FIELD.width; x += ARENA.plankGap) {
      ctx.fillRect(x, FIELD.groundY + ARENA.plankY, ARENA.plankW, ARENA.plankH);
    }
  }

  /** The fighter's pose for its current state, in the facing direction. */
  function pose(f) {
    const p = {
      lean: 0,
      armFront: 0.5,
      armBack: -0.4,
      legFront: 0.25,
      legBack: -0.25,
      crouchBy: 0,
      reachArm: 0,
      reachLeg: 0,
      raiseArm: false,
      down: false,
      cheer: false,
      bob: Math.sin(f.idleTime * 3) * 2,
    };
    if (f.state === STATE_WALK) {
      const s = Math.sin(f.walkCycle);
      p.legFront = 0.5 * s;
      p.legBack = -0.5 * s;
      p.armFront = 0.5 + 0.3 * s;
      p.armBack = -0.4 - 0.3 * s;
    } else if (f.state === STATE_BLOCK) {
      p.crouchBy = 10;
      p.armFront = 1.5;
      p.armBack = 1.2;
      p.lean = -0.15;
    } else if (f.state === STATE_ATTACK && f.move) {
      const m = MOVES[f.move];
      const windup = Math.min(1, f.moveFrame / Math.max(1, m.startup));
      if (f.move === 'jab') { p.reachArm = 52 * windup; p.armFront = 0.1; }
      else if (f.move === 'kick') { p.reachLeg = 78 * windup; p.legFront = -1.2; p.lean = 0.25; }
      else if (f.move === 'uppercut') { p.raiseArm = true; p.reachArm = 40 * windup; p.crouchBy = 8; }
      else if (f.move === 'fireball') { p.armFront = 1.3; p.armBack = 1.3; p.lean = 0.2; }
    } else if (f.state === STATE_HIT) {
      p.lean = -0.35;
      p.armFront = -1.2;
      p.armBack = -1.0;
    } else if (f.state === STATE_KO) {
      p.down = true;
    } else if (f.state === STATE_WIN) {
      p.cheer = true;
      p.armFront = -2.6;
      p.armBack = -2.2;
    }
    return p;
  }

  /** Joint positions for a fighter in a pose, in logical coordinates. */
  function joints(f, p) {
    const dir = f.facing;
    const feetY = f.y + FIGHTER.height;
    const hipY = feetY - BODY.hipDrop + p.crouchBy;
    const shoulderY = hipY - BODY.torsoTop + p.bob * 0.4;
    const headY = shoulderY - BODY.headDrop;
    const leanX = Math.sin(p.lean) * 30;
    const armSwing = 18;
    const legSwing = 22;
    return {
      dir, feetY, hipY, shoulderY, headY, leanX,
      hipX: f.x,
      frontFootX: f.x + dir * (26 + Math.sin(p.legFront) * legSwing + p.reachLeg),
      backFootX: f.x - dir * (24 + Math.sin(p.legBack) * 20),
      frontKneeX: f.x + dir * (14 + Math.sin(p.legFront) * 10 + p.reachLeg * 0.5),
      backKneeX: f.x - dir * (12 + Math.sin(p.legBack) * 8),
      headX: f.x + leanX,
      shoulderX: f.x + leanX * 0.6,
      frontHandX: f.x + leanX * 0.6 + dir * (22 + Math.cos(p.armFront) * armSwing + p.reachArm),
      frontHandY: shoulderY + 16 + Math.sin(p.armFront) * armSwing - (p.raiseArm ? 34 : 0),
      backHandX: f.x + leanX * 0.6 - dir * (16 + Math.cos(p.armBack) * 14),
      backHandY: shoulderY + 18 + Math.sin(p.armBack) * 14,
    };
  }

  function drawFighter(f) {
    const c = f.colors;
    const p = pose(f);
    const j = joints(f, p);
    const half = BODY.halfWidth;
    ctx.save();
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(f.x, j.feetY + 4, BODY.shadowRX, BODY.shadowRY, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.down) {
      // Fallen flat: body along the ground, head to the facing side.
      const y0 = j.feetY - 16;
      const bodyLen = 132;
      ctx.fillStyle = c.dark;
      roundBox(ctx, f.x - bodyLen / 2, y0 - 14, bodyLen, 28, 14);
      ctx.fill();
      ctx.fillStyle = c.skin;
      ctx.beginPath();
      ctx.arc(f.x + j.dir * 78, y0 - 2, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.main;
      ctx.fillRect(f.x + j.dir * 66, y0 - 14, 10, 8);
      ctx.restore();
      return;
    }
    // Legs: back leg first, then front leg.
    limb(j.hipX, j.hipY, j.backKneeX, j.hipY + 28, BODY.legW, c.dark);
    limb(j.backKneeX, j.hipY + 28, j.backFootX, j.feetY, BODY.legW, c.dark);
    limb(j.hipX, j.hipY, j.frontKneeX, j.hipY + 28, BODY.legW, c.main);
    limb(j.frontKneeX, j.hipY + 28, j.frontFootX, j.feetY, BODY.legW, c.main);
    // Torso with belt.
    const torsoX = f.x - half + j.leanX * 0.4;
    ctx.fillStyle = c.main;
    roundBox(ctx, torsoX, j.shoulderY, half * 2, j.hipY - j.shoulderY + 6, 12);
    ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.fillRect(torsoX, j.hipY - 8, half * 2, 8);
    ctx.fillStyle = c.accent;
    ctx.fillRect(f.x - 4 + j.leanX * 0.4, j.hipY - 8, 8, 8);
    // Head with hair and headband.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(j.headX, j.headY, BODY.headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.arc(j.headX, j.headY - BODY.hairDrop, BODY.headR, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.accent;
    ctx.fillRect(j.headX - BODY.headR, j.headY - 8, BODY.headR * 2, BODY.bandH);
    // Eye on the facing side.
    ctx.fillStyle = '#1a1216';
    ctx.beginPath();
    ctx.arc(j.headX + j.dir * 7, j.headY - 1, BODY.eyeR, 0, Math.PI * 2);
    ctx.fill();
    // Arms: back arm first, then front arm; gloves on both hands.
    limb(j.shoulderX, j.shoulderY + 8, j.backHandX, j.backHandY, BODY.armW, c.dark);
    limb(j.shoulderX, j.shoulderY + 8, j.frontHandX, j.frontHandY, BODY.armW, c.main);
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(j.frontHandX, j.frontHandY, BODY.gloveR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(j.backHandX, j.backHandY, BODY.gloveR, 0, Math.PI * 2);
    ctx.fill();
    if (p.cheer) {
      writeText('★', j.headX + j.dir * 10, j.headY - 34, 22, PALETTE.gold, 'center');
    }
    // Hit flash.
    if (f.attackFlash > 0) {
      ctx.fillStyle = 'rgba(255, 233, 168, 0.35)';
      ctx.beginPath();
      ctx.arc(f.x, j.shoulderY + 20, 70, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawProjectile(p) {
    const color = p.owner === 0 ? '#ffb03a' : '#7ef0e0';
    const trail = 34;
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
    ctx.lineTo(p.x - Math.sign(p.vx) * (p.radius + trail), p.y);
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
    if (hp > 50) return PALETTE.hpFull;
    if (hp > 25) return PALETTE.hpMid;
    return PALETTE.hpLow;
  }

  function drawHud(state) {
    const [a, b] = state.fighters;
    const y = HUD.top;
    const inset = HUD.hpInset;
    const w = HUD.hpWidth;
    const h = HUD.hpHeight;
    const rightX = FIELD.width - inset - w;
    // Health bar backings.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    roundBox(ctx, inset - 6, y - 6, w + 12, h + 12, 8);
    ctx.fill();
    roundBox(ctx, rightX - 6, y - 6, w + 12, h + 12, 8);
    ctx.fill();
    // P1 bar drains from the right edge, P2 from the left.
    ctx.fillStyle = '#3a1520';
    ctx.fillRect(inset, y, w, h);
    ctx.fillStyle = hpColor(a.hp);
    ctx.fillRect(inset + w * (1 - a.hp / 100), y, w * (a.hp / 100), h);
    ctx.fillStyle = '#3a1520';
    ctx.fillRect(rightX, y, w, h);
    ctx.fillStyle = hpColor(b.hp);
    ctx.fillRect(rightX, y, w * (b.hp / 100), h);
    // Names and round pips.
    writeText('KIRA  ·  P1', inset, y - 12, 20, PALETTE.kira, 'left', 700);
    writeText('VOLT  ·  P2', FIELD.width - inset, y - 12, 20, PALETTE.volt, 'right', 700);
    const pipY = y + h + HUD.pipY;
    for (let i = 0; i < 2; i += 1) {
      ctx.fillStyle = i < a.roundsWon ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(inset + 6 + i * HUD.pipGap, pipY, HUD.pipR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i < b.roundsWon ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(FIELD.width - inset - 6 - i * HUD.pipGap, pipY, HUD.pipR, 0, Math.PI * 2);
      ctx.fill();
    }
    // Timer in a ring at the centre.
    const t = Math.max(0, Math.ceil(state.timer));
    const cy = y + h / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, cy, HUD.timerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, cy, HUD.timerR, 0, Math.PI * 2);
    ctx.stroke();
    writeText(String(t), FIELD.width / 2, cy + 11, 30, PALETTE.text, 'center', 800);
    // Meter bars in the bottom corners, clear of the footer line.
    const my = HUD.meterY;
    const mw = HUD.meterWidth;
    const mh = HUD.meterHeight;
    writeText('METER — fireball costs 30', inset, my - 8, 14, PALETTE.muted, 'left');
    writeText('METER — fireball costs 30', FIELD.width - inset, my - 8, 14, PALETTE.muted, 'right');
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(inset, my, mw, mh);
    ctx.fillRect(FIELD.width - inset - mw, my, mw, mh);
    ctx.fillStyle = PALETTE.meter;
    ctx.fillRect(inset, my, mw * (a.meter / 100), mh);
    ctx.fillRect(FIELD.width - inset - mw + mw * (1 - b.meter / 100), my, mw * (b.meter / 100), mh);
    // Controls footer on one line.
    writeText('P1: A/D move · W jump · S block · F jab · G kick · H uppercut · J fireball    |    P2: ←/→ move · ↑ jump · ↓ block · , jab · . kick · / uppercut · Right Shift fireball', FIELD.width / 2, HUD.footerY, 13, PALETTE.muted, 'center');
  }

  /** A big centre banner with a title and an optional subtitle. */
  function banner(title, sub, big) {
    ctx.fillStyle = 'rgba(10, 6, 12, 0.45)';
    ctx.fillRect(0, 250, FIELD.width, 150);
    writeText(title, FIELD.width / 2, 330, big ? 84 : 64, PALETTE.gold, 'center', 900);
    if (sub) writeText(sub, FIELD.width / 2, 372, 24, PALETTE.text, 'center');
  }

  /** A centred panel with a title, lines and an optional prompt. */
  function panel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundBox(ctx, x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    roundBox(ctx, x, y, width, height, 14);
    ctx.stroke();
    writeText(title, FIELD.width / 2, y + 62, 52, PALETTE.gold, 'center', 900);
    lines.forEach((line, i) => {
      writeText(line.text, FIELD.width / 2, y + 108 + i * 32, line.size || 20, line.color || PALETTE.muted, 'center', line.weight);
    });
    if (prompt) writeText(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.gold, 'center');
  }

  function drawTitle(state, best) {
    // Title screen: fighters posed facing each other under the logo.
    const [a, b] = state.fighters;
    writeText('EMBER CLASH', FIELD.width / 2, TITLE.logoY, 84, PALETTE.gold, 'center', 900);
    writeText('a two-player fighting game', FIELD.width / 2, TITLE.taglineY, 24, PALETTE.text, 'center');
    writeText('KIRA', a.x, a.y - 24, 26, PALETTE.kira, 'center', 800);
    writeText('VOLT', b.x, b.y - 24, 26, PALETTE.volt, 'center', 800);
    // Mode buttons (clickable; also keys 1 / 2).
    const bw = TITLE.buttonWidth;
    const bh = TITLE.buttonHeight;
    const by = TITLE.buttonTop;
    const mid = FIELD.width / 2;
    ctx.fillStyle = '#e5484d';
    roundBox(ctx, mid - bw - 16, by, bw, bh, 10);
    ctx.fill();
    ctx.fillStyle = '#3fa7ff';
    roundBox(ctx, mid + 16, by, bw, bh, 10);
    ctx.fill();
    writeText('1 · TWO PLAYERS', mid - bw / 2 - 16, by + 41, 24, '#ffffff', 'center', 700);
    writeText('2 · VS CPU', mid + bw / 2 + 16, by + 41, 24, '#ffffff', 'center', 700);
    writeText('P1: A/D move · W jump · S block · F jab · G kick · H uppercut · J fireball', FIELD.width / 2, TITLE.controlsY, 18, PALETTE.text, 'center');
    writeText('P2: ←/→ move · ↑ jump · ↓ block · , jab · . kick · / uppercut · Right Shift fireball', FIELD.width / 2, TITLE.controlsY2, 18, PALETTE.text, 'center');
    writeText('First to 2 rounds wins the match · 60 second rounds · block by holding away', FIELD.width / 2, TITLE.rulesY, 16, PALETTE.muted, 'center');
    if (best > 0) writeText(`Best match: ${best}`, FIELD.width / 2, TITLE.bestY, 16, PALETTE.muted, 'center');
  }

  function drawRangeGuide(state) {
    // Ground range markers for the moves shot: dashed lines from the
    // attacker's front foot out to the jab and kick reaches, with end ticks.
    const [a] = state.fighters;
    const front = a.x + a.facing * (FIGHTER.width / 2);
    const gy = FIELD.groundY + 16;
    const jabX = front + a.facing * MOVES.jab.reach;
    const kickX = front + a.facing * MOVES.kick.reach;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffb03a';
    ctx.beginPath();
    ctx.moveTo(front, gy);
    ctx.lineTo(jabX, gy);
    ctx.stroke();
    ctx.strokeStyle = '#7ef0e0';
    ctx.beginPath();
    ctx.moveTo(front, gy + 12);
    ctx.lineTo(kickX, gy + 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffb03a';
    ctx.beginPath();
    ctx.moveTo(jabX, gy - 6);
    ctx.lineTo(jabX, gy + 6);
    ctx.stroke();
    ctx.strokeStyle = '#7ef0e0';
    ctx.beginPath();
    ctx.moveTo(kickX, gy + 6);
    ctx.lineTo(kickX, gy + 18);
    ctx.stroke();
    writeText('JAB reach 84', jabX, gy - 14, 16, '#ffb03a', 'center', 700);
    writeText('KICK reach 138', kickX, gy + 34, 16, '#7ef0e0', 'center', 700);
    writeText('FIREBALL crosses the whole arena', FIELD.width / 2, 120, 18, PALETTE.text, 'center', 700);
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
    if (state.phase === PHASE_INTRO) banner(state.banner, state.bannerSub, false);
    else if (state.phase === PHASE_FIGHT && state.phaseTime < 0.7 && state.banner === 'FIGHT!') {
      banner('FIGHT!', '', true);
    } else if (state.phase === PHASE_ROUND_END) banner(state.banner, state.bannerSub, true);
    else if (state.phase === PHASE_MATCH_END) {
      banner(state.banner, state.bannerSub, true);
      writeText('Press Space or click for a rematch', FIELD.width / 2, 420, 22, PALETTE.text, 'center');
    }
    if (screen === SCREEN_PAUSED) {
      panel('Paused', [{ text: 'The fighters wait for you.' }], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const winner = state.fighters[state.matchWinner];
      panel(`${winner ? winner.name : ''} wins the match`, [
        { text: `Rounds: KIRA ${state.fighters[0].roundsWon} — ${state.fighters[1].roundsWon} VOLT`, color: PALETTE.text },
        { text: 'Rematch or pick a new mode from the title screen.', size: 18 },
      ], 'Press Space for a rematch');
    }
  }

  /** Title-screen button hit test in 1280x720 logical coordinates. Returns '2p' | 'cpu' | null. */
  function titleButtonAt(x, y) {
    const bw = TITLE.buttonWidth;
    const bh = TITLE.buttonHeight;
    const by = TITLE.buttonTop;
    const mid = FIELD.width / 2;
    if (y >= by && y <= by + bh) {
      if (x >= mid - bw - 16 && x <= mid - 16) return '2p';
      if (x >= mid + 16 && x <= mid + bw + 16) return 'cpu';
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
