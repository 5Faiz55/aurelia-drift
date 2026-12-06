// The game's rules and state, with no drawing and no browser in it: the ship's thrust
// and drift, fuel and hull, the eight chartable bodies, the scan pulse, discoveries,
// the log and the mission clock. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
import { BODIES, COMET, FIELD, FIELD_TOP, GATE, MISSION, SHIP, SOL_SECONDS, STAR } from './config.js';

export const EVENT_DISCOVER = 1;
export const EVENT_SCAN = 2;
export const EVENT_REFUEL = 4;
export const EVENT_BUMP = 8;
export const EVENT_ALARM = 16;
export const EVENT_OVER = 32;
export const EVENT_COMPLETE = 64;
export const EVENT_COMET = 128;

const LOG_MAX = 40;

function formatClock(elapsed) {
  const sol = 1 + Math.floor(elapsed / SOL_SECONDS);
  const within = elapsed % SOL_SECONDS;
  const minutes = Math.floor(within / 60);
  const seconds = Math.floor(within % 60);
  return { sol, text: `SOL ${sol} · ${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}` };
}

export function createWorld(random) {
  // Fixed scenery, drawn from the seed once: stars, nebula blobs, craters, belt rocks.
  const stars = [];
  for (let index = 0; index < 220; index += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: 0.5 + random() * 1.6, depth: 0.3 + random() * 0.7, twinkle: random() * Math.PI * 2 });
  }
  const nebulae = [];
  for (let index = 0; index < 5; index += 1) {
    nebulae.push({ x: random() * FIELD.width, y: random() * FIELD.height, radius: 180 + random() * 220, hue: [214, 262, 190, 16, 300][index], alpha: 0.08 + random() * 0.07 });
  }
  const bodies = BODIES.map((body) => {
    const craters = [];
    const count = body.kind === 'belt' ? 0 : 3 + Math.floor(random() * 4);
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const distance = random() * body.radius * 0.55;
      craters.push({ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, radius: body.radius * (0.12 + random() * 0.2) });
    }
    const rocks = [];
    if (body.kind === 'belt') {
      for (let index = 0; index < 26; index += 1) {
        const angle = random() * Math.PI * 2;
        const distance = random() * body.radius;
        rocks.push({ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, radius: 2 + random() * 5, spin: random() * Math.PI * 2 });
      }
    }
    return { ...body, discovered: false, revealed: !body.hidden, craters, rocks };
  });

  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false };
  const pulse = { active: false, x: 0, y: 0, radius: 0 };
  // The comet crosses corner to corner on its own clock: one diagonal per pass,
  // then a gap, then the opposite diagonal. Its direction is fixed by the seed.
  const comet = { active: false, sampled: false, passed: false, x: 0, y: 0, vx: 0, vy: 0, nextAt: COMET.firstAt };
  const cometFlip = random() < 0.5;
  const cometRun = Math.sqrt((FIELD.width + 120) ** 2 + (FIELD.height + 80) ** 2);
  comet.vx = (cometFlip ? 1 : -1) * ((FIELD.width + 120) / cometRun) * COMET.speed;
  comet.vy = ((FIELD.height + 80) / cometRun) * COMET.speed;
  comet.startX = cometFlip ? -60 : FIELD.width + 60;
  // The diagonal starts low enough that it passes under Aurelia's glare
  // instead of through it: at the cover freeze the comet reads against dark
  // sky, not washed out by the sun.
  comet.startY = 180;
  const log = [];
  const state = {
    ship, bodies, pulse, comet, log, stars, nebulae,
    fuel: MISSION.fuelStart, hull: MISSION.hullStart,
    ore: 0, data: 0, credits: 0, charted: 0,
    elapsed: 0, scanCooldown: 0, bumpCooldown: 0, alarmCooldown: 0,
    strandedTimer: 0, over: false, complete: false, overReason: '',
    swiftBonus: false, freeScans: MISSION.freeScans,
    navTarget: null, banner: null, bannerTimer: 0,
  };

  function addLog(tag, text) {
    const clock = formatClock(state.elapsed);
    log.unshift({ sol: clock.sol, time: clock.text, tag, text });
    if (log.length > LOG_MAX) log.length = LOG_MAX;
  }

  function reset() {
    ship.x = GATE.x;
    ship.y = GATE.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    pulse.active = false;
    pulse.radius = 0;
    log.length = 0;
    state.fuel = MISSION.fuelStart;
    state.hull = MISSION.hullStart;
    state.ore = 0;
    state.data = 0;
    state.credits = 0;
    state.charted = 0;
    state.elapsed = 0;
    state.scanCooldown = 0;
    state.bumpCooldown = 0;
    state.alarmCooldown = 0;
    state.strandedTimer = 0;
    state.over = false;
    state.complete = false;
    state.overReason = '';
    state.swiftBonus = false;
    state.freeScans = MISSION.freeScans;
    state.navTarget = null;
    state.banner = null;
    state.bannerTimer = 0;
    comet.active = false;
    comet.sampled = false;
    comet.passed = false;
    comet.nextAt = COMET.firstAt;
    for (const body of bodies) {
      body.discovered = false;
      body.revealed = !body.hidden;
    }
    addLog('SYSTEM', 'Launch from Gate Aurelia. Survey the Reach — chart all 8 bodies.');
    addLog('SYSTEM', 'Korr\u2019s ice moon Ilya and the derelict Hollow Saint carry fuel.');
  }

  function discover(body) {
    body.discovered = true;
    state.charted += 1;
    state.ore += body.ore;
    state.data += body.data;
    state.credits += body.credits;
    let event = EVENT_DISCOVER;
    if (body.refuel) {
      state.fuel = Math.min(MISSION.fuelStart, state.fuel + body.refuel);
      event |= EVENT_REFUEL;
    }
    state.banner = { title: `DISCOVERED — ${body.name}`, line: body.blurb };
    state.bannerTimer = 3.2;
    addLog('CHARTED', `${body.name} charted. +${body.ore} ore, +${body.credits} cr, +${body.data} data.`);
    if (body.refuel) addLog('FUEL', `${body.name} topped the tanks. Fuel ${Math.round(state.fuel)}.`);
    if (state.charted === bodies.length) {
      state.complete = true;
      state.over = true;
      state.overReason = 'complete';
      if (state.elapsed < MISSION.swiftSeconds) {
        state.swiftBonus = true;
        state.credits += MISSION.swiftBonus;
        addLog('BONUS', `Swift survey — all 8 charted before the Sol 2 window closed. +${MISSION.swiftBonus} cr.`);
      }
      addLog('SYSTEM', 'All 8 bodies charted. The Reach is mapped — mission complete.');
      return event | EVENT_COMPLETE | EVENT_OVER;
    }
    return event;
  }

  /** Start a scan pulse from the ship; returns EVENT_SCAN when one fires.
   * The first scans of a run are free; after that a ping costs fuel. */
  function scan() {
    if (state.over || state.scanCooldown > 0) return 0;
    if (state.freeScans <= 0 && state.fuel < SHIP.scanCost) return 0;
    if (state.freeScans > 0) state.freeScans -= 1;
    else state.fuel -= SHIP.scanCost;
    state.scanCooldown = SHIP.scanCooldown;
    pulse.active = true;
    pulse.x = ship.x;
    pulse.y = ship.y;
    pulse.radius = 4;
    return EVENT_SCAN;
  }

  function distanceTo(x, y, body) {
    const dx = x - body.x;
    const dy = y - body.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * One fixed step. `thrust` is {x, y} in [-1, 1] (keys, or the autopilot's
   * steering); `wantScan` fires one scan pulse; `boost` (Shift) trades fuel
   * for speed. With `staging` set (the title screen's backdrop) the ship
   * flies but burns no fuel and takes no damage.
   * Returns what happened as flags.
   */
  function step(dt, thrust, wantScan, staging, boost) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (state.bumpCooldown > 0) state.bumpCooldown -= dt;
    if (state.alarmCooldown > 0) state.alarmCooldown -= dt;
    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) state.banner = null;
    }

    if (wantScan) events |= scan();

    // Thrust: keys or autopilot, only while there is fuel to burn. Boosting
    // pushes harder and faster, and drinks the tanks 2.5x as fast.
    const magnitude = Math.min(1, Math.sqrt(thrust.x * thrust.x + thrust.y * thrust.y));
    ship.thrusting = false;
    ship.boosting = false;
    if (magnitude > 0.05 && (staging || state.fuel > 0)) {
      const nx = thrust.x / Math.max(magnitude, 0.001);
      const ny = thrust.y / Math.max(magnitude, 0.001);
      const force = SHIP.thrust * (boost ? SHIP.boostThrust : 1);
      ship.vx += nx * force * magnitude * dt;
      ship.vy += ny * force * magnitude * dt;
      if (!staging) {
        const burn = boost ? SHIP.boostBurn : SHIP.fuelBurn;
        state.fuel = Math.max(0, state.fuel - burn * magnitude * dt);
      }
      ship.thrusting = true;
      ship.boosting = Boolean(boost);
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    const topSpeed = boost ? SHIP.boostMaxSpeed : SHIP.maxSpeed;
    if (speed > topSpeed) {
      ship.vx = (ship.vx / speed) * topSpeed;
      ship.vy = (ship.vy / speed) * topSpeed;
    }
    if (speed > 24) ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < FIELD_TOP + SHIP.radius) { ship.y = FIELD_TOP + SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }

    // The star's glare: close in, the hull cooks (not while staging the title backdrop).
    const starDistance = Math.sqrt((ship.x - STAR.x) ** 2 + (ship.y - STAR.y) ** 2);
    if (!staging && starDistance < MISSION.starHazardRadius + STAR.radius) {
      state.hull = Math.max(0, state.hull - MISSION.starHazardDrain * dt);
      if (state.alarmCooldown <= 0) {
        state.alarmCooldown = 2;
        addLog('HAZARD', 'Hull cooking in Aurelia\u2019s glare — back off!');
        events |= EVENT_ALARM;
      }
    }

    // The scan pulse grows, then dies; its edge discovers what it passes.
    if (pulse.active) {
      pulse.radius += SHIP.scanSpeed * dt;
      if (pulse.radius >= SHIP.scanRadius) pulse.active = false;
    }

    // The comet: on its own clock, crossing the field and then gone until the
    // next pass. It flies in staging too (the title backdrop wants it there);
    // only a real run can sample its dust.
    if (!comet.active && state.elapsed >= comet.nextAt) {
      comet.active = true;
      comet.sampled = false;
      // Every pass after the first takes the opposite diagonal.
      if (comet.passed) {
        comet.startX = comet.startX < 0 ? FIELD.width + 60 : -60;
        comet.vx = -comet.vx;
      }
      comet.x = comet.startX;
      comet.y = comet.startY;
    }
    if (comet.active) {
      comet.x += comet.vx * dt;
      comet.y += comet.vy * dt;
      if (comet.x < -80 || comet.x > FIELD.width + 80 || comet.y < -80 || comet.y > FIELD.height + 80) {
        comet.active = false;
        comet.passed = true;
        comet.nextAt = state.elapsed + COMET.gapSeconds;
      } else if (!staging && !comet.sampled) {
        const dx = ship.x - comet.x;
        const dy = ship.y - comet.y;
        if (dx * dx + dy * dy < COMET.sampleRadius * COMET.sampleRadius) {
          comet.sampled = true;
          state.credits += COMET.sampleCredits;
          state.data += COMET.sampleData;
          addLog('COMET', `Comet dust sampled. +${COMET.sampleCredits} cr, +${COMET.sampleData} data.`);
          events |= EVENT_COMET;
        }
      }
    }

    // Bodies: hidden ones resolve when the ship closes in; discoveries land on
    // a close pass or on the scan pulse's edge.
    for (const body of bodies) {
      if (body.hidden && !body.revealed && distanceTo(ship.x, ship.y, body) < body.revealRange) {
        body.revealed = true;
        addLog('SIGNAL', 'Sensor ghost resolved — an uncharted body hangs here.');
      }
      const shipDistance = distanceTo(ship.x, ship.y, body);
      if (!body.discovered && body.revealed) {
        const pulseHits = pulse.active && Math.abs(pulse.radius - distanceTo(pulse.x, pulse.y, body)) < body.radius + 10;
        // Whisper only answers a scan: flying past it is not enough.
        const closePass = shipDistance < body.radius + 25 && !body.scanOnly;
        if (pulseHits || closePass) {
          events |= discover(body);
          if (state.over) return events;
          continue;
        }
      }
      // Bumping a solid body costs hull and bounces the ship off. The belt is
      // sparse rock, not a wall, so it lets the ship through.
      if (body.kind !== 'belt' && shipDistance < body.radius + SHIP.radius && state.bumpCooldown <= 0) {
        state.bumpCooldown = MISSION.bumpCooldown;
        const nx = (ship.x - body.x) / Math.max(shipDistance, 0.001);
        const ny = (ship.y - body.y) / Math.max(shipDistance, 0.001);
        const along = ship.vx * nx + ship.vy * ny;
        if (along < 0) {
          ship.vx -= 1.6 * along * nx;
          ship.vy -= 1.6 * along * ny;
        }
        ship.x = body.x + nx * (body.radius + SHIP.radius + 1);
        ship.y = body.y + ny * (body.radius + SHIP.radius + 1);
        if (!staging) {
          state.hull = Math.max(0, state.hull - MISSION.bumpDamage);
          addLog('HAZARD', `Grazed ${body.name}. Hull ${Math.round(state.hull)}.`);
          events |= EVENT_BUMP;
        }
      }
    }

    // Aurelia itself is solid: brush its disc and the ship bounces off, scorched.
    if (starDistance < STAR.radius + SHIP.radius && state.bumpCooldown <= 0) {
      state.bumpCooldown = MISSION.bumpCooldown;
      const nx = (ship.x - STAR.x) / Math.max(starDistance, 0.001);
      const ny = (ship.y - STAR.y) / Math.max(starDistance, 0.001);
      const along = ship.vx * nx + ship.vy * ny;
      if (along < 0) {
        ship.vx -= 1.6 * along * nx;
        ship.vy -= 1.6 * along * ny;
      }
      ship.x = STAR.x + nx * (STAR.radius + SHIP.radius + 1);
      ship.y = STAR.y + ny * (STAR.radius + SHIP.radius + 1);
      if (!staging) {
        state.hull = Math.max(0, state.hull - MISSION.bumpDamage);
        addLog('HAZARD', `Brushed Aurelia’s photosphere. Hull ${Math.round(state.hull)}.`);
        events |= EVENT_BUMP;
      }
    }

    // Staging (the title backdrop) never ends the run.
    if (staging) return events;

    // Out of fuel: drift, then the rescue beacon answers and the run ends.
    if (state.fuel <= 0) {
      state.strandedTimer += dt;
      if (state.strandedTimer > MISSION.strandedSeconds) {
        state.over = true;
        state.overReason = 'stranded';
        addLog('SYSTEM', 'Tanks dry. The rescue tug found Kestrel adrift.');
        return events | EVENT_OVER;
      }
    } else {
      state.strandedTimer = 0;
    }
    if (state.hull <= 0) {
      state.over = true;
      state.overReason = 'breach';
      addLog('SYSTEM', 'Hull breach. Kestrel is coming home in pieces.');
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, scan, discover, formatClock };
}
