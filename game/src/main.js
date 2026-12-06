// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
// Clicking the map sets a course the ship steers itself along; Space scans.
//
// ?seed=N fixes the star system. ?shot=start|play|discovery|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, SHIP, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ALARM, EVENT_BUMP, EVENT_COMET, EVENT_DISCOVER, EVENT_OVER, EVENT_REFUEL, EVENT_SCAN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best haul then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pendingScan = false;
  let titleTime = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    titleTime = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart all 8 bodies before the tanks run dry.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.credits > best) {
      best = world.state.credits;
      saveBest(best);
    }
    announce(world.state.complete ? `Mission complete. ${world.state.credits} credits.` : `Run over. ${world.state.credits} credits.`);
  }

  /** Steer toward the clicked course target, if one is set and far enough away. */
  function autopilotThrust() {
    const target = world.state.navTarget;
    if (target === null) return { x: 0, y: 0 };
    const ship = world.state.ship;
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < 24) {
      world.state.navTarget = null;
      return { x: 0, y: 0 };
    }
    const wantSpeed = Math.min(190, distance * 0.9);
    const wantVx = (dx / distance) * wantSpeed;
    const wantVy = (dy / distance) * wantSpeed;
    const ax = (wantVx - ship.vx) / (SHIP.thrust * STEP);
    const ay = (wantVy - ship.vy) / (SHIP.thrust * STEP);
    const magnitude = Math.sqrt(ax * ax + ay * ay);
    if (magnitude <= 1) return { x: ax, y: ay };
    return { x: ax / magnitude, y: ay / magnitude };
  }

  /** One frame's worth of one-shot presses: confirm, pause, scan and clicks. */
  function handleActions(actions) {
    const click = input.takeClick();
    if (click !== null) {
      audio.unlock();
      if (screen === SCREEN_PLAY) {
        // Convert the click from CSS pixels to playfield coordinates: the canvas
        // fills the window, so the field's offset and scale come from its rect.
        const rect = canvas.getBoundingClientRect();
        const viewScale = Math.min(rect.width / 1280, rect.height / 720);
        const offsetX = (rect.width - 1280 * viewScale) / 2;
        const offsetY = (rect.height - 720 * viewScale) / 2;
        world.state.navTarget = { x: (click.x - offsetX) / viewScale, y: (click.y - offsetY) / viewScale };
      }
    }
    // Space scans while playing — and launches from the title / game-over screens,
    // which is what those panels promise ("Press Space or click to launch").
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) pendingScan = true;
    if (actions & (ACTION_CONFIRM | ACTION_SCAN) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title backdrop drifts gently, staged: no fuel burned, no damage.
      titleTime += STEP;
      const thrust = titleTime < 0.6 ? { x: 0.2, y: 0 } : { x: 0, y: 0 };
      world.step(STEP, thrust, false, true);
      return;
    }
    const keys = input.thrust();
    const hasKeys = keys.x !== 0 || keys.y !== 0;
    if (hasKeys) world.state.navTarget = null;
    const thrust = hasKeys ? keys : autopilotThrust();
    const wantScan = pendingScan;
    pendingScan = false;
    const events = world.step(STEP, thrust, wantScan, false, input.boost());
    if (events & EVENT_SCAN) audio.playScan();
    if (events & EVENT_DISCOVER) audio.playDiscovery();
    if (events & EVENT_COMET) audio.playDiscovery();
    if (events & EVENT_REFUEL) audio.playRefuel();
    if (events & EVENT_BUMP) audio.playBump();
    if (events & EVENT_ALARM) audio.playAlarm();
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions(input.takeActions());
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aurelia Drift. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
