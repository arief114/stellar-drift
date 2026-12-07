// Ship: thrust, rotation, drift and the gravity slingshot. The ship has real inertia:
// thrust accelerates it, drag slows it a little, and braking is a choice, not a given.

import { SHIP, SLINGSHOT, SCORE } from './config.js';

/** A fresh ship, parked beside the home station. */
export function createShip(x, y) {
  return {
    x, y,
    angle: -Math.PI / 2,
    vx: 0, vy: 0,
    thrusting: false,
    invulnerable: 0,
    slingCooldown: 0,
    slung: false,
  };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/**
 * One fixed step of flight. `input` is {thrust, turn, brake}. Returns a list of
 * event strings the world turns into banners, sounds and log entries.
 */
export function stepShip(ship, input, dt, state) {
  const events = [];
  const burn = SHIP.fuelBurn * (1 - 0.25 * state.upgrades.engine);
  if (input.thrust && state.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
    state.fuel = Math.max(0, state.fuel - burn * dt);
    ship.thrusting = true;
  } else {
    ship.thrusting = false;
  }
  ship.angle += input.turn * SHIP.turnSpeed * dt;
  if (input.brake) {
    ship.vx *= Math.pow(SHIP.brake, dt * 60);
    ship.vy *= Math.pow(SHIP.brake, dt * 60);
  }
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = shipSpeed(ship);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.invulnerable > 0) ship.invulnerable -= dt;
  if (ship.slingCooldown > 0) ship.slingCooldown -= dt;

  // Gravity slingshot: cross the dashed ring around the star fast enough and the
  // star throws you onward. One boost per pass, then a short cooldown.
  const system = state.systems[state.current];
  const ringR = system.starR + SLINGSHOT.ringGap;
  const dStar = Math.hypot(ship.x, ship.y);
  const inRing = Math.abs(dStar - ringR) < 26;
  if (inRing && speed > SLINGSHOT.minSpeed && ship.slingCooldown <= 0) {
    ship.vx *= SLINGSHOT.boost;
    ship.vy *= SLINGSHOT.boost;
    ship.slingCooldown = SLINGSHOT.cooldown;
    ship.slung = true;
    state.score += SLINGSHOT.points;
    state.slingshots += 1;
    events.push('slingshot');
  } else if (!inRing) {
    ship.slung = false;
  }
  return events;
}

/** Steering helper: turn toward a point, thrust when lined up, brake when close. */
export function steerToward(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const desired = Math.atan2(dy, dx);
  let diff = desired - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const speed = shipSpeed(ship);
  return {
    turn: Math.max(-1, Math.min(1, diff * 2.5)),
    thrust: Math.abs(diff) < 0.6 && dist > 70,
    brake: dist < 130 && speed > 170,
    dist,
  };
}

/** Push the ship away from a circle it hit; returns true when a bump happened. */
export function bounceOff(ship, cx, cy, radius) {
  const dx = ship.x - cx;
  const dy = ship.y - cy;
  const d = Math.hypot(dx, dy);
  const min = radius + SHIP.radius;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  ship.x = cx + nx * min;
  ship.y = cy + ny * min;
  const dot = ship.vx * nx + ship.vy * ny;
  if (dot < 0) {
    ship.vx -= 1.6 * dot * nx;
    ship.vy -= 1.6 * dot * ny;
  }
  return true;
}
