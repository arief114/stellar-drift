// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between six screens: title, play, star map, paused, game over
// and win. Clicking space steers the ship (autopilot); keys always override the click.
//
// ?seed=N fixes the cluster. ?shot=start|play|map|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a shot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, stepWorld, contextPrompt } from './world.js';
import { createRandom } from './random.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_SCAN, ACTION_MAP, ACTION_LOG, ACTION_RESTART } from './input.js';
import { createRenderer, SCREEN_MAP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createSfx } from './audio.js';
import { stageShot } from './shots.js';
import { steerToward } from './ship.js';
import { canJump, doJump } from './map.js';
import { buyUpgrade } from './station.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas, seed);
const sfx = createSfx();

// Test hook: the playtest script reads the live state through this handle.
window.__game = { world, state: world.state };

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__game.state = world.state;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Screen point -> star-map cluster point (the map overlay's own transform). */
function mapPoint(x, y) {
  return { x: (x - 640) / 0.62, y: (y - 400) / 0.62 };
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let clickTarget = null;

  // Dock menu keys 1-5 buy upgrades while the station menu is open.
  window.addEventListener('keydown', (event) => {
    const state = world.state;
    if (!state.dockOpen || state.mode !== 'play') return;
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
    const index = keys.indexOf(event.code);
    if (index < 0) return;
    const itemKeys = ['tank', 'scan', 'engine', 'repair', 'refuel'];
    if (buyUpgrade(state, itemKeys[index])) sfx.pickup();
  });

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    window.__game.state = world.state;
    world.state.mode = 'play';
    screen = SCREEN_PLAY;
    clickTarget = null;
    sfx.unlock();
    announce('Playing. Chart three systems, find three anomalies, build the Pelita Artifact.');
  }

  function playEventSounds() {
    const state = world.state;
    const events = state.events.splice(0);
    for (const e of events) {
      if (e === 'slingshot') sfx.slingshot();
      else if (e === 'scan') sfx.scan();
      else if (e === 'pickup') sfx.pickup();
      else if (e === 'crystal') sfx.crystal();
      else if (e === 'discovery') sfx.discovery();
      else if (e === 'hit') sfx.hit();
      else if (e === 'jump') sfx.jump();
      else if (e === 'win') sfx.win();
      else if (e === 'lose') sfx.lose();
    }
  }

  function endGame() {
    const state = world.state;
    screen = state.mode === 'win' ? SCREEN_WIN : SCREEN_OVER;
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    announce(state.mode === 'win' ? `Cluster charted. Score ${state.score}.` : `Game over. Score ${state.score}. Best ${best}.`);
  }

  function handleActions() {
    const state = world.state;
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
        startGame();
        return;
      }
      if (screen === SCREEN_MAP) {
        // Click a system on the star map to jump there.
        const mp = mapPoint(click.x, click.y);
        let target = -1;
        let bestD = Infinity;
        for (const s of state.systems) {
          const d = Math.hypot(mp.x - s.map.x, mp.y - s.map.y);
          if (d < 60 && d < bestD) {
            bestD = d;
            target = s.index;
          }
        }
        if (target >= 0) {
          const check = canJump(state, target);
          if (check.ok) {
            doJump(state, target);
            state.mapOpen = false;
            screen = SCREEN_PLAY;
            sfx.jump();
            announce(`Jumped to system ${state.systems[target].name}.`);
          } else {
            state.jumpMsg = check.why;
          }
        }
        return;
      }
      if (screen === SCREEN_PLAY) {
        // Click space: autopilot to that world point.
        const camX = Math.max(-560, Math.min(560, state.ship.x - 640));
        const camY = Math.max(-840, Math.min(840, state.ship.y - 360));
        clickTarget = { x: click.x + camX, y: click.y + camY };
        return;
      }
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_WIN || screen === SCREEN_PLAY)) {
      if (state.rescueOffered && screen === SCREEN_PLAY) {
        // Rescue is handled inside stepWorld via the same action.
      } else {
        startGame();
      }
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_MAP && screen === SCREEN_PLAY) {
      screen = SCREEN_MAP;
      state.mapOpen = true;
    } else if (actions & ACTION_MAP && screen === SCREEN_MAP) {
      screen = SCREEN_PLAY;
      state.mapOpen = false;
    } else if (actions & ACTION_LOG && screen === SCREEN_PLAY) {
      state.showLog = !state.showLog;
    }
    // Scan / dock / mine actions reach the world through the step below.
    world.pendingActions = (world.pendingActions || 0) | actions;
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      stepWorld(state, STEP, { thrust: false, turn: 0, brake: false, mineHeld: false }, 0);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    // Input: keys steer; a click target steers until a key takes over.
    let inputState = {
      thrust: input.thrust(),
      turn: input.turn(),
      brake: input.brake(),
      mineHeld: input.mineHeld(),
    };
    if (inputState.thrust || inputState.turn !== 0 || inputState.brake) clickTarget = null;
    if (clickTarget) {
      const steer = steerToward(state.ship, clickTarget.x, clickTarget.y);
      inputState = { thrust: steer.thrust, turn: steer.turn, brake: steer.brake, mineHeld: input.mineHeld() };
      if (steer.dist < 40) clickTarget = null;
    }
    const actions = world.pendingActions || 0;
    world.pendingActions = 0;
    stepWorld(state, STEP, inputState, actions);
    playEventSounds();
    if (state.mode === 'over' || state.mode === 'win') endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Stellar Drift. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
