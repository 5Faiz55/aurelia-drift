// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (fly to the nearest uncharted body, scan when close, detour for
// fuel when the tanks run low), so the frame is what a real game looks like and the
// same seed always gives the same frame.
import { SHIP, STAR, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Keep this far from Aurelia's centre: its glare cooks the hull inside 196 px. */
const STAR_CLEARANCE = 235;

const START_SECONDS = 5;
const PLAY_SECONDS = 12;
const END_LIMIT_SECONDS = 420;

/** Pick where the autopilot flies next: fuel first, then the nearest uncharted body. */
function pickTarget(state) {
  const ship = state.ship;
  function distance(body) {
    const dx = body.x - ship.x;
    const dy = body.y - ship.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  if (state.fuel < 38) {
    let refuel = null;
    for (const body of state.bodies) {
      if (body.refuel && !body.discovered && (refuel === null || distance(body) < distance(refuel))) refuel = body;
    }
    if (refuel !== null) return refuel;
  }
  let target = null;
  for (const body of state.bodies) {
    if (body.discovered || !body.revealed) continue;
    if (target === null || distance(body) < distance(target)) target = body;
  }
  if (target !== null) return target;
  for (const body of state.bodies) {
    if (!body.discovered && (target === null || distance(body) < distance(target))) target = body;
  }
  return target;
}

/**
 * Steer toward `target`: a proportional controller that asks for the velocity
 * that closes the gap, then turns the gap between that and the real velocity
 * into a thrust vector.
 */
function steer(state, target) {
  const ship = state.ship;
  // Too close to Aurelia: thrust straight away from the star until clear.
  const sx = ship.x - STAR.x;
  const sy = ship.y - STAR.y;
  const starDistance = Math.sqrt(sx * sx + sy * sy);
  if (starDistance < STAR_CLEARANCE) {
    return { x: sx / Math.max(starDistance, 0.001), y: sy / Math.max(starDistance, 0.001) };
  }
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance < 24) return { x: 0, y: 0 };
  const wantSpeed = Math.min(190, distance * 0.9);
  const wantVx = (dx / distance) * wantSpeed;
  const wantVy = (dy / distance) * wantSpeed;
  const ax = (wantVx - ship.vx) / (SHIP.thrust * STEP);
  const ay = (wantVy - ship.vy) / (SHIP.thrust * STEP);
  const magnitude = Math.sqrt(ax * ax + ay * ay);
  if (magnitude <= 1) return { x: ax, y: ay };
  return { x: ax / magnitude, y: ay / magnitude };
}

/** True when the ship is close enough to the target that a scan can reach it. */
function inScanRange(state, target) {
  const dx = target.x - state.ship.x;
  const dy = target.y - state.ship.y;
  return Math.sqrt(dx * dx + dy * dy) < target.radius + 130;
}

function autopilotStep(world, state) {
  const target = pickTarget(state);
  if (target === null) return 0;
  const thrust = steer(state, target);
  const wantScan = inScanRange(state, target) && state.scanCooldown <= 0;
  return world.step(STEP, thrust, wantScan);
}

/**
 * Set `world` to the named scene (start, play, discovery or end; any other name is
 * start) and return the screen to draw over it and the best credits to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'discovery') {
    // Fly to the derelict without scanning, scan once in range, and freeze while
    // the pulse is still expanding and the discovery banner is up.
    const saint = state.bodies.find((body) => body.id === 'saint');
    let scanned = false;
    for (let index = 0; index < 200 / STEP; index += 1) {
      const thrust = steer(state, saint);
      if (world.step(STEP, thrust, false) & EVENT_OVER) break;
      if (inScanRange(state, saint)) {
        world.step(STEP, { x: 0, y: 0 }, true);
        scanned = true;
        break;
      }
    }
    if (scanned) {
      // Brake to a stop while the pulse travels, so the frame catches the ship
      // holding off the derelict with the pulse ring still expanding and the
      // discovery banner up (the pulse needs ~0.5 s to reach the Saint).
      const speed = Math.sqrt(state.ship.vx * state.ship.vx + state.ship.vy * state.ship.vy);
      const brake = speed > 1
        ? { x: -state.ship.vx / speed, y: -state.ship.vy / speed }
        : { x: 0, y: 0 };
      for (let index = 0; index < 0.72 / STEP; index += 1) world.step(STEP, brake, false);
    }
    return { screen: SCREEN_PLAY, best: state.credits };
  }
  if (name === 'end') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (autopilotStep(world, state) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: Math.max(state.credits, 0) };
  }
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      if (autopilotStep(world, state) & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: state.credits };
  }
  // A gentle drift to the right, staged: no fuel burned, no damage, no end.
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    const thrust = index < 0.6 / STEP ? { x: 0.2, y: 0 } : { x: 0, y: 0 };
    world.step(STEP, thrust, false, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
