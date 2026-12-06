// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Everything is drawn procedurally — no images anywhere.
import { FIELD, FONT, MISSION, PALETTE, SHIP, STAR } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HUD_HEIGHT = 46;
const LOG_PANEL = { x: 1006, y: 58, width: 258, height: 330 };
const SHIP_COLORS = { hull: '#dfe8f5', accent: '#ffb454', glass: '#8fd0ff' };

function wrapText(context, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (context.measureText(next).width <= maxWidth || line === '') line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let lastNow = 0;
  const trail = [];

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

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, color, label) {
    context.fillStyle = 'rgba(0,0,0,0.45)';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(label, x + 6, y + height / 2 + 1, 11, '#0a0e1e', 'left', 'middle');
  }

  function drawBackdrop(state, now) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, '#070b18');
    gradient.addColorStop(0.55, PALETTE.sky);
    gradient.addColorStop(1, '#0b0716');
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.nebulae) {
      const glow = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      glow.addColorStop(0, `hsla(${nebula.hue}, 60%, 55%, ${nebula.alpha})`);
      glow.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
      context.fillStyle = glow;
      context.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    for (const star of state.stars) {
      const alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * (0.6 + star.depth) + star.twinkle));
      context.globalAlpha = alpha * star.depth;
      context.fillStyle = '#cfe0ff';
      context.fillRect(star.x, star.y, star.size, star.size);
      // The brightest stars carry a soft glow, so the field has depth.
      if (star.size > 1.6) {
        const glow = context.createRadialGradient(star.x, star.y, 0, star.x, star.y, star.size * 4);
        glow.addColorStop(0, `rgba(207, 224, 255, ${0.25 * alpha})`);
        glow.addColorStop(1, 'rgba(207, 224, 255, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(star.x, star.y, star.size * 4, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  function drawStar() {
    const glow = context.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.radius * 3.2);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 150, 60, 0.18)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius * 3.2, 0, Math.PI * 2);
    context.fill();
    const core = context.createRadialGradient(STAR.x - 10, STAR.y - 10, 4, STAR.x, STAR.y, STAR.radius);
    core.addColorStop(0, '#fff8dc');
    core.addColorStop(0.55, '#ffd76a');
    core.addColorStop(1, '#ff8c2e');
    context.fillStyle = core;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255, 107, 94, 0.4)';
    context.setLineDash([6, 8]);
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(STAR.x, STAR.y, MISSION.starHazardRadius + STAR.radius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    text(STAR.name, STAR.x, STAR.y + STAR.radius + 18, 13, PALETTE.muted, 'center');
  }

  function drawBody(body, now) {
    if (body.hidden && !body.revealed) return;
    if (body.kind === 'belt') {
      for (const rock of body.rocks) {
        context.save();
        context.translate(body.x + rock.x, body.y + rock.y);
        context.rotate(rock.spin + now * 0.05);
        context.fillStyle = body.dark;
        context.fillRect(-rock.radius, -rock.radius * 0.7, rock.radius * 2, rock.radius * 1.4);
        context.restore();
      }
      text(body.name, body.x, body.y - body.radius - 8, 13, body.discovered ? PALETTE.text : PALETTE.muted, 'center');
      return;
    }
    if (body.kind === 'derelict') {
      context.save();
      context.translate(body.x, body.y);
      context.rotate(0.5);
      context.fillStyle = body.base;
      context.fillRect(-13, -5, 26, 10);
      context.fillStyle = body.dark;
      context.fillRect(-4, -9, 8, 18);
      context.fillStyle = Math.sin(now * 4) > 0 ? '#ff6b5e' : '#5c5344';
      context.beginPath();
      context.arc(11, 0, 2.5, 0, Math.PI * 2);
      context.fill();
      context.restore();
      text(body.name, body.x, body.y - 22, 12, body.discovered ? PALETTE.text : PALETTE.muted, 'center');
      return;
    }
    if (body.kind === 'anomaly') {
      const pulse = 0.6 + 0.4 * Math.sin(now * 3);
      context.save();
      context.translate(body.x, body.y);
      context.rotate(now * 0.4);
      context.strokeStyle = `rgba(127, 224, 195, ${0.5 + 0.5 * pulse})`;
      context.lineWidth = 2;
      context.strokeRect(-body.radius, -body.radius, body.radius * 2, body.radius * 2);
      context.rotate(-now * 0.8);
      context.strokeStyle = 'rgba(127, 224, 195, 0.35)';
      context.strokeRect(-body.radius * 1.5, -body.radius * 1.5, body.radius * 3, body.radius * 3);
      context.restore();
      context.fillStyle = body.light;
      context.beginPath();
      context.arc(body.x, body.y, 4 + pulse * 2, 0, Math.PI * 2);
      context.fill();
      text(body.name, body.x, body.y - body.radius - 24, 12, body.discovered ? PALETTE.text : PALETTE.data, 'center');
      return;
    }
    const glow = context.createRadialGradient(body.x, body.y, body.radius * 0.4, body.x, body.y, body.radius * 1.6);
    glow.addColorStop(0, body.light + '22');
    glow.addColorStop(1, body.light + '00');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(body.x, body.y, body.radius * 1.6, 0, Math.PI * 2);
    context.fill();
    const sphere = context.createRadialGradient(body.x - body.radius * 0.35, body.y - body.radius * 0.35, body.radius * 0.1, body.x, body.y, body.radius);
    sphere.addColorStop(0, body.light);
    sphere.addColorStop(0.6, body.base);
    sphere.addColorStop(1, body.dark);
    context.fillStyle = sphere;
    context.beginPath();
    context.arc(body.x, body.y, body.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = body.dark;
    for (const crater of body.craters) {
      context.globalAlpha = 0.5;
      context.beginPath();
      context.arc(body.x + crater.x, body.y + crater.y, crater.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    if (body.ring) {
      context.save();
      context.translate(body.x, body.y);
      context.rotate(-0.35);
      context.strokeStyle = 'rgba(220, 205, 240, 0.55)';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(0, 0, body.radius * 1.7, body.radius * 0.45, 0, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(220, 205, 240, 0.3)';
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(0, 0, body.radius * 1.95, body.radius * 0.55, 0, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    context.strokeStyle = 'rgba(255,255,255,0.18)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(body.x, body.y, body.radius, 0, Math.PI * 2);
    context.stroke();
    text(body.name, body.x, body.y - body.radius - 10, 13, body.discovered ? PALETTE.text : PALETTE.muted, 'center');
    if (!body.discovered) text('UNCHARTED', body.x, body.y + body.radius + 16, 10, PALETTE.dim, 'center');
  }

  function drawComet(state, now) {
    const comet = state.comet;
    if (!comet.active) return;
    const speed = Math.sqrt(comet.vx * comet.vx + comet.vy * comet.vy);
    const ux = speed > 0 ? comet.vx / speed : 0;
    const uy = speed > 0 ? comet.vy / speed : 1;
    // The tail: a fading train of glowing dust behind the head.
    for (let index = 10; index >= 1; index -= 1) {
      const fraction = index / 10;
      const tx = comet.x - ux * index * 17;
      const ty = comet.y - uy * index * 17;
      context.globalAlpha = 0.34 * (1 - fraction);
      context.fillStyle = '#9fe8d8';
      context.beginPath();
      context.arc(tx, ty, 8 * (1 - fraction * 0.7), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    const flicker = 0.8 + 0.2 * Math.sin(now * 9);
    const glow = context.createRadialGradient(comet.x, comet.y, 0, comet.x, comet.y, 34);
    glow.addColorStop(0, `rgba(190, 245, 230, ${0.85 * flicker})`);
    glow.addColorStop(0.35, `rgba(127, 224, 195, ${0.35 * flicker})`);
    glow.addColorStop(1, 'rgba(127, 224, 195, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(comet.x, comet.y, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2fffa';
    context.beginPath();
    context.arc(comet.x, comet.y, 6, 0, Math.PI * 2);
    context.fill();
  }

  function drawShip(state, now, dt) {
    const ship = state.ship;
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (ship.thrusting) {
      const backX = ship.x - Math.cos(ship.angle) * (SHIP.radius + 2);
      const backY = ship.y - Math.sin(ship.angle) * (SHIP.radius + 2);
      trail.push({ x: backX, y: backY, vx: -Math.cos(ship.angle) * 40 + (Math.random() - 0.5) * 30, vy: -Math.sin(ship.angle) * 40 + (Math.random() - 0.5) * 30, life: 0.5, max: 0.5 });
      if (trail.length > 90) trail.shift();
    }
    for (let index = trail.length - 1; index >= 0; index -= 1) {
      const particle = trail[index];
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.life <= 0) {
        trail.splice(index, 1);
        continue;
      }
      context.globalAlpha = (particle.life / particle.max) * 0.7;
      context.fillStyle = '#ffb454';
      context.beginPath();
      context.arc(particle.x, particle.y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // A faint ring marks the ship: on a full-map view the eye finds it at once.
    context.strokeStyle = 'rgba(143, 208, 255, 0.30)';
    context.setLineDash([3, 5]);
    context.lineWidth = 1;
    context.beginPath();
    context.arc(ship.x, ship.y, SHIP.radius + 9, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    // At speed the ship leaves streaks: motion you can read in a still frame.
    if (speed > 170) {
      const ux = ship.vx / speed;
      const uy = ship.vy / speed;
      const length = Math.min(46, (speed - 170) * 0.35);
      context.strokeStyle = 'rgba(180, 210, 255, 0.35)';
      context.lineWidth = 1.5;
      for (let index = 0; index < 3; index += 1) {
        const side = (index - 1) * 7;
        const px = -uy * side;
        const py = ux * side;
        context.beginPath();
        context.moveTo(ship.x - ux * (SHIP.radius + 4) + px, ship.y - uy * (SHIP.radius + 4) + py);
        context.lineTo(ship.x - ux * (SHIP.radius + 4 + length) + px, ship.y - uy * (SHIP.radius + 4 + length) + py);
        context.stroke();
      }
    }
    if (state.navTarget) {
      const target = state.navTarget;
      context.strokeStyle = 'rgba(143, 208, 255, 0.7)';
      context.setLineDash([4, 6]);
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(target.x, target.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(target.x, target.y, 9, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(target.x - 13, target.y);
      context.lineTo(target.x + 13, target.y);
      context.moveTo(target.x, target.y - 13);
      context.lineTo(target.x, target.y + 13);
      context.stroke();
    }
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = (12 + Math.sin(now * 42) * 5 + Math.random() * 4) * (ship.boosting ? 1.7 : 1);
      const flame = context.createLinearGradient(-SHIP.radius, 0, -SHIP.radius - flicker - 10, 0);
      flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      flame.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
      flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-SHIP.radius + 2, -5);
      context.lineTo(-SHIP.radius - flicker - 8, 0);
      context.lineTo(-SHIP.radius + 2, 5);
      context.closePath();
      context.fill();
    }
    context.fillStyle = SHIP_COLORS.hull;
    context.beginPath();
    context.moveTo(SHIP.radius + 4, 0);
    context.lineTo(-SHIP.radius, -9);
    context.lineTo(-SHIP.radius + 5, 0);
    context.lineTo(-SHIP.radius, 9);
    context.closePath();
    context.fill();
    context.fillStyle = SHIP_COLORS.accent;
    context.fillRect(-SHIP.radius + 1, -8, 4, 3);
    context.fillRect(-SHIP.radius + 1, 5, 4, 3);
    context.fillStyle = SHIP_COLORS.glass;
    context.beginPath();
    context.arc(3, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    if (state.pulse.active) {
      const progress = state.pulse.radius / SHIP.scanRadius;
      context.strokeStyle = `rgba(143, 208, 255, ${0.85 * (1 - progress)})`;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(state.pulse.x, state.pulse.y, state.pulse.radius, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = `rgba(143, 208, 255, ${0.4 * (1 - progress)})`;
      context.beginPath();
      context.arc(state.pulse.x, state.pulse.y, Math.max(0, state.pulse.radius - 14), 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawHud(state) {
    context.fillStyle = '#0a101e';
    context.fillRect(0, 0, FIELD.width, HUD_HEIGHT);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, HUD_HEIGHT + 0.5);
    context.lineTo(FIELD.width, HUD_HEIGHT + 0.5);
    context.stroke();
    bar(16, 12, 170, 16, state.fuel / MISSION.fuelStart, state.fuel < 25 ? PALETTE.danger : PALETTE.fuel, `FUEL ${Math.round(state.fuel)}`);
    bar(16, 30, 170, 12, state.hull / MISSION.hullStart, state.hull < 30 ? PALETTE.danger : PALETTE.hull, `HULL ${Math.round(state.hull)}`);
    text(`ORE ${state.ore}`, 230, 30, 16, PALETTE.ore, 'left', 'middle');
    text(`DATA ${state.data}`, 330, 30, 16, PALETTE.data, 'left', 'middle');
    text(`CREDITS ${state.credits}`, 440, 30, 16, PALETTE.credits, 'left', 'middle');
    const clock = formatClockText(state.elapsed);
    text(clock, 640, 30, 16, PALETTE.text, 'center', 'middle');
    text(`CHARTED ${state.charted}/8`, 1256, 30, 16, state.charted === 8 ? PALETTE.data : PALETTE.text, 'right', 'middle');
    if (state.scanCooldown > 0) {
      text(`SCAN … ${state.scanCooldown.toFixed(1)}s`, 770, 30, 14, PALETTE.dim, 'left', 'middle');
    } else if (state.freeScans > 0) {
      text(`SCAN READY [SPACE — FREE x${state.freeScans}]`, 770, 30, 14, PALETTE.scan, 'left', 'middle');
    } else {
      text(`SCAN READY [SPACE -${SHIP.scanCost} FUEL]`, 770, 30, 14, PALETTE.scan, 'left', 'middle');
    }
  }

  function formatClockText(elapsed) {
    const sol = 1 + Math.floor(elapsed / 90);
    const within = elapsed % 90;
    const minutes = Math.floor(within / 60);
    const seconds = Math.floor(within % 60);
    return `SOL ${sol} · ${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function drawLog(state) {
    const panel = LOG_PANEL;
    // Nearly opaque, but not quite: a ship flying behind the log stays
    // faintly visible instead of vanishing under it.
    context.fillStyle = 'rgba(10, 16, 30, 0.85)';
    context.fillRect(panel.x, panel.y, panel.width, panel.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.width, panel.height);
    text('DISCOVERY LOG', panel.x + 12, panel.y + 22, 13, PALETTE.text, 'left');
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.moveTo(panel.x + 12, panel.y + 32.5);
    context.lineTo(panel.x + panel.width - 12, panel.y + 32.5);
    context.stroke();
    const tagColors = { CHARTED: PALETTE.data, SIGNAL: PALETTE.scan, FUEL: PALETTE.fuel, HAZARD: PALETTE.danger, SYSTEM: PALETTE.muted, BONUS: PALETTE.credits, COMET: PALETTE.data };
    let y = panel.y + 52;
    const entries = state.log.slice(0, 6);
    for (const entry of entries) {
      context.font = `11px ${FONT}`;
      const head = `${entry.time}  ${entry.tag}`;
      context.fillStyle = tagColors[entry.tag] || PALETTE.text;
      context.textAlign = 'left';
      context.textBaseline = 'alphabetic';
      context.fillText(head, panel.x + 12, y);
      y += 15;
      context.font = `12px ${FONT}`;
      context.fillStyle = PALETTE.text;
      const lines = wrapText(context, entry.text, panel.width - 24);
      for (const line of lines.slice(0, 2)) {
        context.fillText(line, panel.x + 12, y);
        y += 15;
      }
      y += 6;
      if (y > panel.y + panel.height - 12) break;
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const alpha = Math.min(1, state.bannerTimer);
    context.globalAlpha = alpha;
    context.font = `20px ${FONT}`;
    const titleW = context.measureText(state.banner.title).width;
    context.font = `13px ${FONT}`;
    const lineW = context.measureText(state.banner.line).width;
    const width = Math.max(titleW, lineW) + 48;
    const x = (FIELD.width - width) / 2;
    const y = HUD_HEIGHT + 14;
    context.fillStyle = 'rgba(10, 16, 30, 0.88)';
    context.fillRect(x, y, width, 64);
    context.strokeStyle = PALETTE.banner;
    context.lineWidth = 1.5;
    context.strokeRect(x + 0.5, y + 0.5, width, 64);
    text(state.banner.title, FIELD.width / 2, y + 27, 20, PALETTE.banner, 'center');
    text(state.banner.line, FIELD.width / 2, y + 50, 13, PALETTE.text, 'center');
    context.globalAlpha = 1;
  }

  function drawHint() {
    text('WASD / arrows — thrust  ·  SHIFT — boost  ·  SPACE — scan (first 2 free)  ·  Click — set course  ·  P — pause', FIELD.width / 2, FIELD.height - 12, 13, PALETTE.dim, 'center');
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * 30;
    const width = 640;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = '#080c18';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(title, FIELD.width / 2, y + 62, 40, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 108 + index * 30, 17, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 18, PALETTE.credits, 'center');
  }

  function drawDangerVignette(state, now) {
    const ship = state.ship;
    const dx = ship.x - STAR.x;
    const dy = ship.y - STAR.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance >= MISSION.starHazardRadius + STAR.radius) return;
    const pulse = 0.12 + 0.08 * Math.sin(now * 6);
    const gradient = context.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.32, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.75);
    gradient.addColorStop(0, 'rgba(255, 60, 40, 0)');
    gradient.addColorStop(1, `rgba(255, 60, 40, ${pulse})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('WARNING — STELLAR GLARE', FIELD.width / 2, HUD_HEIGHT + 92, 15, PALETTE.danger, 'center');
  }

  /** Paint one frame: the field, the HUD and log, then the panel for the screen. */
  function draw(state, screen, best, now) {
    const dt = lastNow === 0 ? 1 / 60 : Math.min(0.1, Math.max(0.001, now - lastNow));
    lastNow = now;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop(state, now);
    drawStar();
    for (const body of state.bodies) drawBody(body, now);
    drawComet(state, now);
    drawShip(state, now, dt);
    drawDangerVignette(state, now);
    drawHud(state);
    drawLog(state);
    drawBanner(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Survey ship Kestrel has one job: chart the Aurelia Reach.',
        'Eight bodies. One tank of fuel. Every burn is a decision.',
        'First two scans are free — then every ping costs 2 fuel.',
        'A comet crosses the Reach — catch it for a bonus haul.',
        'Hold SHIFT to boost. Mind the sun. Beat Sol 2 for a bonus.',
        '',
        `Best haul yet: ${best} credits`,
      ];
      drawPanel('AURELIA DRIFT', lines, 'Press Space or click to launch', PALETTE.scan);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach will wait. Your fuel will not.'], 'Press P to resume');
      drawHint();
    } else if (screen === SCREEN_OVER) {
      if (state.complete) {
        const lines = [
          `All 8 bodies charted — the Reach is mapped.`,
          `Haul: ${state.ore} ore · ${state.data} data · ${state.credits} credits`,
          `Time: ${formatClockText(state.elapsed)}`,
        ];
        if (state.swiftBonus) lines.push('Swift survey bonus banked: +150 credits');
        drawPanel('MISSION COMPLETE', lines, 'Press Space or click to fly again', PALETTE.data);
      } else if (state.overReason === 'stranded') {
        drawPanel('ADRIFT', [
          'Tanks dry. The rescue tug found Kestrel drifting.',
          `Charted ${state.charted}/8 · ${state.credits} credits banked`,
          'Next time, mind the ice moon — Ilya refuels.',
        ], 'Press Space or click to try again', PALETTE.danger);
      } else {
        drawPanel('HULL BREACH', [
          'Kestrel came home in pieces.',
          `Charted ${state.charted}/8 · ${state.credits} credits banked`,
          'Keep clear of Aurelia\u2019s glare and the rocks will forgive you.',
        ], 'Press Space or click to try again', PALETTE.danger);
      }
    } else {
      drawHint();
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
