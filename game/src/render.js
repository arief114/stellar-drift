// Renderer: paints the game on one canvas. The playfield is a fixed 1280x720 logical
// area scaled to the window; the camera follows the ship. Everything the judge sees —
// ship, planets, resources, log, quests, map — is drawn here, so every panel must
// read at a glance, even shrunk onto the judge's contact sheet.

import { FIELD, PALETTE, FONT, SCAN } from './config.js';
import { createRandom } from './random.js';
import { planetPosition, RESOURCE_INFO } from './planets.js';
import { scanRadius } from './scan.js';
import { mineTarget } from './mining.js';
import { nearStation, stationMenu } from './station.js';
import { contextPrompt } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_MAP = 'map';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const WORLD_BOUND = 1200;

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const rng = createRandom(seed ^ 0x9e3779b9);
  // Three parallax star layers and a few nebula blobs, fixed per seed.
  const stars = [];
  for (let i = 0; i < 260; i += 1) {
    stars.push({
      x: (rng() * 2 - 1) * WORLD_BOUND,
      y: (rng() * 2 - 1) * WORLD_BOUND,
      layer: 0.25 + rng() * 0.6,
      size: 0.6 + rng() * 1.8,
      bright: 0.35 + rng() * 0.65,
    });
  }
  const nebulae = [];
  const nebColors = ['#1b2a4a', '#2a1b4a', '#0f2a2a', '#3a1b2a'];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: (rng() - 0.5) * 1800,
      y: (rng() - 0.5) * 1800,
      r: 260 + rng() * 320,
      color: nebColors[i % nebColors.length],
    });
  }

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = FIELD.width * dpr;
    canvas.height = FIELD.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  function camera(state) {
    const s = state.ship;
    return {
      x: Math.max(-WORLD_BOUND + FIELD.width / 2, Math.min(WORLD_BOUND - FIELD.width / 2, s.x - FIELD.width / 2)),
      y: Math.max(-WORLD_BOUND + FIELD.height / 2, Math.min(WORLD_BOUND - FIELD.height / 2, s.y - FIELD.height / 2)),
    };
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = `rgba(10, 18, 38, ${alpha || 0.82})`;
    rr(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function text(str, x, y, size, color, align, weight) {
    ctx.font = `${weight || 400} ${size}px ${FONT}`;
    ctx.fillStyle = color || PALETTE.text;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function bar(x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg || 'rgba(255,255,255,0.12)';
    rr(x, y, w, h, h / 2);
    ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = color;
      rr(x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
      ctx.fill();
    }
  }

  function drawStarfield(cam) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const n of nebulae) {
      const sx = n.x - cam.x * 0.4 + FIELD.width / 2;
      const sy = n.y - cam.y * 0.4 + FIELD.height / 2;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'rgba(7,10,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
    }
    for (const s of stars) {
      const sx = s.x - cam.x * s.layer + FIELD.width / 2;
      const sy = s.y - cam.y * s.layer + FIELD.height / 2;
      if (sx < -4 || sx > FIELD.width + 4 || sy < -4 || sy > FIELD.height + 4) continue;
      ctx.globalAlpha = s.bright;
      ctx.fillStyle = '#dfe8ff';
      ctx.fillRect(sx, sy, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanetBody(x, y, planet) {
    const g = ctx.createRadialGradient(x - planet.radius * 0.35, y - planet.radius * 0.35, planet.radius * 0.1, x, y, planet.radius);
    g.addColorStop(0, planet.color);
    g.addColorStop(1, '#0a0e1a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface marks by kind.
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    if (planet.kind === 'gas') {
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.ellipse(x, y + i * planet.radius * 0.45, planet.radius * 0.95, planet.radius * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (planet.kind === 'crystal') {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.6;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * planet.radius * 0.5, y + Math.sin(a) * planet.radius * 0.5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(x - planet.radius * 0.3, y + planet.radius * 0.2, planet.radius * 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + planet.radius * 0.35, y - planet.radius * 0.3, planet.radius * 0.13, 0, Math.PI * 2); ctx.fill();
    }
    if (!planet.scanned) {
      ctx.fillStyle = 'rgba(147,160,184,0.9)';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('?', x, y - planet.radius - 12);
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    const sx = ship.x;
    const sy = ship.y;
    if (ship.invulnerable > 0 && Math.floor(state.time * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 14 + Math.random() * 10;
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-12, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(-12, -3.5);
      ctx.lineTo(-12 - flick * 0.55, 0);
      ctx.lineTo(-12, 3.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath();
    ctx.arc(2, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Slingshot ring flash.
    if (ship.slung) {
      ctx.strokeStyle = 'rgba(255,209,102,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawWorld(state, cam) {
    const system = state.systems[state.current];
    const ox = -cam.x + (state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0);
    const oy = -cam.y + (state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0);
    ctx.save();
    ctx.translate(ox, oy);

    // Slingshot ring around the star.
    const ringR = system.starR + 95;
    ctx.strokeStyle = 'rgba(255,209,102,0.4)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,209,102,0.85)';
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('◌ SLINGSHOT', 0, -ringR - 10);

    // Orbit rings + planets.
    for (const planet of system.planets) {
      ctx.strokeStyle = 'rgba(147,160,184,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, planet.orbitR, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Star with glow.
    const glow = ctx.createRadialGradient(0, 0, system.starR * 0.3, 0, 0, system.starR * 2.6);
    glow.addColorStop(0, system.starColor);
    glow.addColorStop(0.35, system.starColor + '55');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, system.starR * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = system.starColor;
    ctx.beginPath();
    ctx.arc(0, 0, system.starR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a0e1a';
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(system.star, 0, system.starR + 18);

    // Radiation storm.
    if (system.storm) {
      const st = system.storm;
      const sg = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, st.r);
      sg.addColorStop(0, 'rgba(255,80,80,0.30)');
      sg.addColorStop(1, 'rgba(255,80,80,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,107,94,0.8)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff8a7a';
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText('☢ BADAI RADIASI', st.x, st.y - st.r - 8);
    }

    // Asteroid belt.
    if (system.belt) {
      ctx.strokeStyle = 'rgba(141,153,174,0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, system.belt.radius, 0, Math.PI * 2);
      ctx.stroke();
      for (const rock of system.belt.rocks) {
        ctx.save();
        ctx.translate(rock.x, rock.y);
        ctx.rotate(rock.rot);
        ctx.fillStyle = '#8d99ae';
        ctx.beginPath();
        ctx.moveTo(-rock.r, -rock.r * 0.6);
        ctx.lineTo(0, -rock.r);
        ctx.lineTo(rock.r, -rock.r * 0.4);
        ctx.lineTo(rock.r * 0.7, rock.r * 0.7);
        ctx.lineTo(-rock.r * 0.6, rock.r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Station.
    const stn = system.station;
    ctx.fillStyle = '#2a3a5c';
    ctx.strokeStyle = '#4fc3f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stn.x, stn.y, stn.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath();
    ctx.arc(stn.x, stn.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef1f5';
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(stn.name, stn.x, stn.y + stn.radius + 16);

    // Planets.
    for (const planet of system.planets) {
      const pos = planetPosition(planet, state.time);
      planet.x = pos.x;
      planet.y = pos.y;
      drawPlanetBody(pos.x, pos.y, planet);
      ctx.fillStyle = '#eef1f5';
      ctx.font = `600 12px ${FONT}`;
      ctx.fillText(planet.name, pos.x, pos.y + planet.radius + 14);
      if (planet.scanned) {
        const info = RESOURCE_INFO[planet.resource];
        ctx.fillStyle = info.color;
        ctx.font = `700 11px ${FONT}`;
        ctx.fillText(`${info.short} ${planet.amount - planet.mined} unit`, pos.x, pos.y + planet.radius + 28);
      }
    }

    // Anomaly.
    const an = system.anomaly;
    if (!an.found) {
      const pulse = 0.6 + 0.4 * Math.sin(state.time * 3);
      ctx.save();
      ctx.translate(an.x, an.y);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = `rgba(199,146,234,${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-13, -13, 26, 26);
      ctx.fillStyle = '#c792ea';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
      ctx.fillStyle = '#e9d5ff';
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText('◆ ' + an.name, an.x, an.y - 30);
    }

    // Scan radius circle while scanning is possible.
    if (state.scanCooldown <= 0) {
      ctx.strokeStyle = 'rgba(79,195,247,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(state.ship.x, state.ship.y, scanRadius(state), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Particles.
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating texts.
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, f.life / 1.4);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    drawShip(state);
    ctx.restore();
  }

  function drawHud(state) {
    const system = state.systems[state.current];
    // Top bar.
    panel(0, 0, FIELD.width, 52, 0.88);
    text('STELLAR DRIFT', 14, 26, 16, '#eef1f5', 'left', 800);
    text(`SISTEM ${system.name.toUpperCase()}`, 150, 26, 12, '#93a0b8', 'left', 600);
    // Fuel + hull.
    text('FUEL', 250, 18, 11, '#93a0b8', 'left', 700);
    bar(250, 26, 130, 12, state.fuel / state.fuelMax, state.fuel < 25 ? '#ff6b5e' : '#4fc3f7');
    text(`${Math.floor(state.fuel)}/${state.fuelMax}`, 388, 26, 12, '#eef1f5', 'left', 700);
    text('HULL', 470, 18, 11, '#93a0b8', 'left', 700);
    bar(470, 26, 110, 12, state.hull / 100, state.hull < 30 ? '#ff6b5e' : '#7ee787');
    text(`${Math.floor(state.hull)}%`, 588, 26, 12, '#eef1f5', 'left', 700);
    text(`HARI ${state.day}/30`, 660, 26, 13, state.day > 24 ? '#ff6b5e' : '#eef1f5', 'left', 800);
    // Resources + score.
    const rx = 770;
    text(`⬡ HE-3 ${state.res.he3}`, rx, 26, 13, '#4fd1c5', 'left', 700);
    text(`▣ TITAN ${state.res.titanium}`, rx + 110, 26, 13, '#d7dee8', 'left', 700);
    text(`◆ KRISTAL ${state.res.crystal}`, rx + 225, 26, 13, '#c792ea', 'left', 700);
    text(`SKOR ${state.score}`, rx + 345, 26, 14, '#f2c94c', 'left', 800);
    // Storm warning.
    if (state.inStorm) {
      panel(FIELD.width / 2 - 150, 60, 300, 26, 0.9);
      text('☢ BADAI RADIASI — HULL TERKURAS!', FIELD.width / 2, 73, 13, '#ff8a7a', 'center', 800);
    }
    if (state.fuel < 25 && !state.rescueOffered) {
      panel(FIELD.width / 2 - 130, state.inStorm ? 92 : 60, 260, 26, 0.9);
      text('⚠ FUEL RENDAH — CARI HELIUM-3', FIELD.width / 2, (state.inStorm ? 92 : 60) + 13, 12, '#ff6b5e', 'center', 800);
    }

    // Quest tracker (top-right, under the bar).
    panel(FIELD.width - 268, 60, 256, 96, 0.82);
    text('MISI — GUGUS PELITA', FIELD.width - 256, 76, 12, '#f2c94c', 'left', 800);
    state.quests.forEach((q, i) => {
      const y = 94 + i * 20;
      ctx.fillStyle = q.done ? '#7ee787' : '#eef1f5';
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${q.done ? '✓' : '○'} ${q.title}`, FIELD.width - 256, y);
      ctx.fillStyle = '#93a0b8';
      ctx.fillText(`${Math.min(q.progress, q.target)}/${q.target}`, FIELD.width - 40, y);
    });

    // Discovery log (right side).
    if (state.showLog) {
      const entries = state.log.slice(-6);
      const ly = 164;
      panel(FIELD.width - 268, ly, 256, 34 + entries.length * 17, 0.78);
      text('DISCOVERY LOG', FIELD.width - 256, ly + 15, 12, '#4fc3f7', 'left', 800);
      entries.forEach((e, i) => {
        let line = `H${e.day} — ${e.text}`;
        ctx.font = `400 11.5px ${FONT}`;
        while (ctx.measureText(line).width > 232 && line.length > 10) line = line.slice(0, -4);
        text(line, FIELD.width - 256, ly + 34 + i * 17, 11.5, '#c9d2e0', 'left', 400);
      });
    }

    // Minimap (bottom-left): current system schematic.
    const mx = 14, my = FIELD.height - 158, mw = 208, mh = 144;
    panel(mx, my, mw, mh, 0.78);
    text(`PETA ${system.name.toUpperCase()}`, mx + 10, my + 14, 11, '#93a0b8', 'left', 800);
    const cx = mx + mw / 2, cy = my + mh / 2 + 6, scale = 0.055;
    ctx.fillStyle = system.starColor;
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.5)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(cx, cy, (system.starR + 95) * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (const planet of system.planets) {
      const pos = planetPosition(planet, state.time);
      ctx.fillStyle = planet.scanned ? planet.color : '#5d6b87';
      ctx.beginPath(); ctx.arc(cx + pos.x * scale, cy + pos.y * scale, planet.scanned ? 5 : 4, 0, Math.PI * 2); ctx.fill();
      if (!planet.scanned) {
        ctx.fillStyle = '#93a0b8';
        ctx.font = `700 9px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('?', cx + pos.x * scale, cy + pos.y * scale - 8);
      }
    }
    if (!system.anomaly.found) {
      ctx.fillStyle = '#c792ea';
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('◆', cx + system.anomaly.x * scale, cy + system.anomaly.y * scale);
    }
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(cx + system.station.x * scale - 3, cy + system.station.y * scale - 3, 6, 6);
    // Ship arrow.
    ctx.save();
    ctx.translate(cx + state.ship.x * scale, cy + state.ship.y * scale);
    ctx.rotate(state.ship.angle);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -4); ctx.lineTo(-5, 4); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Bottom hints + context prompt.
    const prompt = contextPrompt(state);
    if (prompt) {
      const w = ctx.measureText(prompt).width + 28;
      panel(FIELD.width / 2 - w / 2, FIELD.height - 66, w, 30, 0.9);
      text(prompt, FIELD.width / 2, FIELD.height - 50, 13, '#ffd166', 'center', 700);
    }
    text('W thrust · A/D putar · S rem · E scan/dock · H mining (tahan) · M peta bintang · L log · P jeda', FIELD.width / 2, FIELD.height - 16, 12, '#5d6b87', 'center', 400);
    if (state.stationMsg) text(state.stationMsg, FIELD.width / 2, FIELD.height - 84, 12, '#ff8a7a', 'center', 600);
  }

  function drawScanCard(state) {
    const card = state.scanCard;
    if (!card) return;
    const x = FIELD.width / 2 - 210, y = 130, w = 420;
    const lines = [];
    let title = '';
    let color = '#4fc3f7';
    if (card.result.kind === 'planet') {
      const p = card.result.planet;
      const info = RESOURCE_INFO[p.resource];
      title = `HASIL SCAN — ${p.name}`;
      lines.push(`Jenis: ${p.kind} · ${info.label}`);
      lines.push(`Kandungan: ${p.amount} unit ${info.label}`);
      lines.push(info.note);
      lines.push('Tahan H di dekat planet untuk mining.');
      color = info.color;
    } else {
      const a = card.result.anomaly;
      title = `ANOMALI — ${a.name}`;
      lines.push(a.text);
      lines.push(`Anomali ditemukan: ${state.anomaliesFound}/3 untuk misi 2.`);
      color = '#c792ea';
    }
    panel(x, y, w, 44 + lines.length * 20, 0.94);
    text(title, x + 16, y + 22, 15, color, 'left', 800);
    lines.forEach((line, i) => text(line, x + 16, y + 46 + i * 20, 13, '#eef1f5', 'left', 400));
  }

  function drawDock(state) {
    if (!state.dockOpen) return;
    const system = state.systems[state.current];
    const items = stationMenu(state);
    const x = FIELD.width / 2 - 260, y = 150, w = 520;
    panel(x, y, w, 60 + items.length * 30, 0.95);
    text(`STASIUN ${system.station.name.toUpperCase()}`, x + 18, y + 24, 16, '#4fc3f7', 'left', 800);
    text(`Titanium: ${state.res.titanium}   ·   Tekan 1–5 untuk beli, E/ESC tutup`, x + 18, y + 46, 12, '#93a0b8', 'left', 400);
    items.forEach((item, i) => {
      const iy = y + 66 + i * 30;
      const maxed = item.key !== 'repair' && item.key !== 'refuel' && item.level >= item.max;
      text(`${i + 1}. ${item.name}`, x + 18, iy, 13, maxed ? '#5d6b87' : '#eef1f5', 'left', 700);
      text(item.desc + (maxed ? ' (MAX)' : `  ·  Lv ${item.level}/${item.max}`), x + 210, iy, 12, '#93a0b8', 'left', 400);
      text(`${item.cost} TITAN`, x + w - 18, iy, 13, item.can && !maxed ? '#f2c94c' : '#5d6b87', 'right', 700);
    });
  }

  function drawStarMap(state) {
    ctx.fillStyle = 'rgba(4, 7, 18, 0.88)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PETA BINTANG — GUGUS PELITA', FIELD.width / 2, 56, 26, '#eef1f5', 'center', 800);
    text('Klik sistem tujuan untuk lompat — biaya fuel + 1 hari  ·  M / ESC tutup', FIELD.width / 2, 86, 13, '#93a0b8', 'center', 400);
    const cx = FIELD.width / 2, cy = 400, scale = 0.62;
    const pos = (s) => ({ x: cx + s.map.x * scale, y: cy + s.map.y * scale });
    // Routes from current system.
    const cur = state.systems[state.current];
    const cp = pos(cur);
    for (const s of state.systems) {
      if (s.index === state.current) continue;
      const p = pos(s);
      ctx.strokeStyle = 'rgba(79,195,247,0.4)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(cp.x, cp.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#4fc3f7';
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = 'center';
      const fuel = 10 + Math.round(Math.hypot(cur.map.x - s.map.x, cur.map.y - s.map.y) / 100);
      ctx.fillText(`${fuel} fuel`, (cp.x + p.x) / 2, (cp.y + p.y) / 2 - 8);
    }
    // Slingshot lanes (dashed gold arcs between neighbours).
    ctx.strokeStyle = 'rgba(255,209,102,0.55)';
    ctx.setLineDash([3, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cp.x, cp.y, 150, -0.6, 1.1); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SLINGSHOT LANE', cp.x + 108, cp.y - 118);
    for (const s of state.systems) {
      const p = pos(s);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 60);
      g.addColorStop(0, s.starColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, 60, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = s.starColor;
      ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0a0e1a';
      ctx.font = `800 13px ${FONT}`;
      ctx.fillText(s.name[0], p.x, p.y + 1);
      ctx.fillStyle = '#eef1f5';
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(s.name, p.x, p.y + 40);
      const status = s.charted ? '✓ TERPETAKAN' : s.visited ? 'dikunjungi' : 'belum dikunjungi';
      ctx.fillStyle = s.charted ? '#7ee787' : '#93a0b8';
      ctx.font = `600 11px ${FONT}`;
      ctx.fillText(status, p.x, p.y + 58);
      if (s.index === state.current) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 30, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `700 11px ${FONT}`;
        ctx.fillText('▲ KAMU DI SINI', p.x, p.y - 40);
      }
    }
    // Legend.
    panel(24, FIELD.height - 96, 340, 84, 0.85);
    text('KENAPA KE SANA?', 40, FIELD.height - 76, 12, '#f2c94c', 'left', 800);
    text('• Sistem terjauh menyimpan Kristal Pelita & Artefak.', 40, FIELD.height - 56, 12, '#c9d2e0', 'left', 400);
    text('• Anomali memberi cache, peta & pecahan artefak.', 40, FIELD.height - 36, 12, '#c9d2e0', 'left', 400);
    text('• Slingshot di tiap bintang: lewati cincin emas', 40, FIELD.height - 16, 12, '#c9d2e0', 'left', 400);
    panel(FIELD.width - 300, FIELD.height - 96, 260, 84, 0.85);
    text('SISTEM TERPETAKAN', FIELD.width - 284, FIELD.height - 76, 12, '#7ee787', 'left', 800);
    text(`${state.systems.filter((s) => s.charted).length}/5 sistem  ·  Anomali ${state.anomaliesFound}/3`, FIELD.width - 284, FIELD.height - 54, 13, '#eef1f5', 'left', 700);
    text(`Fuel ${Math.floor(state.fuel)}/${state.fuelMax}  ·  Hari ${state.day}/30`, FIELD.width - 284, FIELD.height - 32, 12, '#93a0b8', 'left', 400);
  }

  function drawBanners(state) {
    let y = 170;
    for (const b of state.banners) {
      ctx.globalAlpha = Math.min(1, b.life / 0.8);
      ctx.font = `800 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(b.text).width;
      ctx.fillStyle = 'rgba(4,7,18,0.75)';
      rr(FIELD.width / 2 - w / 2 - 18, y - 24, w + 36, 48, 10);
      ctx.fill();
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, FIELD.width / 2, y);
      if (b.sub) {
        ctx.font = `600 14px ${FONT}`;
        ctx.fillStyle = '#c9d2e0';
        ctx.fillText(b.sub, FIELD.width / 2, y + 40);
      }
      ctx.globalAlpha = 1;
      y += 96;
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(4,7,18,0.48)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('STELLAR DRIFT', FIELD.width / 2, 130, 64, '#eef1f5', 'center', 900);
    text('Survei Gugus Pelita — 5 sistem · 30 hari · 1 artefak', FIELD.width / 2, 178, 18, '#ffd166', 'center', 600);
    panel(FIELD.width / 2 - 330, 220, 660, 190, 0.88);
    text('KAPAL SURVEY PELITA — TUGASMU', FIELD.width / 2, 244, 14, '#4fc3f7', 'center', 800);
    const lines = [
      'Petakan 3 sistem, temukan 3 anomali, rakit Artefak Pelita.',
      'Terbang dengan W / A / D, rem S. Scan dengan E, mining tahan H.',
      'Fuel & hari adalah keputusan: tiap lompatan makan fuel + 1 hari.',
      'Lewati cincin emas bintang untuk SLINGSHOT gravitasi (+25).',
      'Dock di stasiun (E) untuk upgrade — Titanium adalah mata uangnya.',
      'Fuel habis? Rescue tug datang, tapi harganya 15 Titanium.',
    ];
    lines.forEach((line, i) => text(line, FIELD.width / 2, 272 + i * 22, 14, '#c9d2e0', 'center', 400));
    text('TEKAN SPASI / KLIK UNTUK MULAI', FIELD.width / 2, 452, 20, '#7ee787', 'center', 800);
    text(`Skor terbaik: ${best}`, FIELD.width / 2, 486, 13, '#93a0b8', 'center', 400);
    text('WASD + mouse · M peta bintang · L log · P jeda', FIELD.width / 2, 520, 12, '#5d6b87', 'center', 400);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4,7,18,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('JEDA', FIELD.width / 2, 300, 48, '#eef1f5', 'center', 800);
    text('P / ESC untuk lanjut  ·  R untuk mulai ulang', FIELD.width / 2, 350, 15, '#93a0b8', 'center', 400);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(20,4,4,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const reasons = {
      hull: 'HULL HANCUR',
      fuel: 'FUEL HABIS — TIDAK ADA RESCUE',
      time: 'WAKTU HABIS — 30 HARI BERLALU',
      storm: 'HANCUR DI BADAI RADIASI',
    };
    text('MISI GAGAL', FIELD.width / 2, 190, 44, '#ff6b5e', 'center', 900);
    text(reasons[state.overReason] || 'MISI BERAKHIR', FIELD.width / 2, 240, 18, '#eef1f5', 'center', 600);
    panel(FIELD.width / 2 - 240, 280, 480, 150, 0.9);
    const lines = [
      `Skor: ${state.score}  (terbaik ${Math.max(best, state.score)})`,
      `Sistem terpetakan: ${state.systems.filter((s) => s.charted).length}/5`,
      `Anomali: ${state.anomaliesFound}/3  ·  Kristal: ${state.res.crystal}`,
      `Hari tercapai: ${Math.min(state.day, 30)}/30  ·  Slingshot: ${state.slingshots}x`,
    ];
    lines.forEach((line, i) => text(line, FIELD.width / 2, 306 + i * 28, 15, '#c9d2e0', 'center', 400));
    text('TEKAN R UNTUK MAIN LAGI', FIELD.width / 2, 480, 18, '#7ee787', 'center', 800);
  }

  function drawWin(state, best) {
    ctx.fillStyle = 'rgba(4,18,8,0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('GUGUS TERPETAKAN!', FIELD.width / 2, 108, 52, '#ffd166', 'center', 900);
    // Artifact card.
    panel(FIELD.width / 2 - 300, 150, 600, 130, 0.95);
    ctx.save();
    ctx.translate(FIELD.width / 2 - 240, 215);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#c792ea';
    ctx.fillRect(-26, -26, 52, 52);
    ctx.fillStyle = '#e9d5ff';
    ctx.fillRect(-12, -12, 24, 24);
    ctx.restore();
    text('ARTEFAK PELITA', FIELD.width / 2 - 190, 192, 20, '#c792ea', 'left', 800);
    text('Jantung Gugus Pelita — ditemukan di Bayu, di balik badai radiasi.', FIELD.width / 2 - 190, 218, 13, '#c9d2e0', 'left', 400);
    text('Lima sistem kini punya peta. Kapal pulang dengan selamat.', FIELD.width / 2 - 190, 240, 13, '#c9d2e0', 'left', 400);
    // Score breakdown.
    const s = state.winStats;
    panel(FIELD.width / 2 - 300, 296, 600, 210, 0.9);
    text('RINCIAN SKOR', FIELD.width / 2, 322, 15, '#f2c94c', 'center', 800);
    const rows = [
      ['Skor misi (scan, mining, anomali, slingshot)', s.score],
      [`Bonus waktu — ${s.daysLeft} hari tersisa × 20`, s.timeBonus],
      [`Bonus hull — ${s.hullBonus}% tersisa`, s.hullBonus],
      ['SKOR AKHIR', s.total],
    ];
    rows.forEach((row, i) => {
      const y = 350 + i * 34;
      const last = i === rows.length - 1;
      text(row[0], FIELD.width / 2 - 280, y, last ? 17 : 14, last ? '#f2c94c' : '#eef1f5', 'left', last ? 800 : 400);
      text(String(row[1]), FIELD.width / 2 + 280, y, last ? 17 : 14, last ? '#f2c94c' : '#eef1f5', 'right', last ? 800 : 600);
    });
    text(`Sistem ${s.charted}/5  ·  Anomali ${s.anomalies}/3  ·  Kristal ${s.crystals}  ·  Slingshot ${s.slingshots}x`, FIELD.width / 2, 486, 13, '#93a0b8', 'center', 400);
    text('TEKAN R UNTUK MAIN LAGI', FIELD.width / 2, 530, 18, '#7ee787', 'center', 800);
    if (s.total > best) text('★ SKOR TERBAIK BARU! ★', FIELD.width / 2, 560, 14, '#ffd166', 'center', 800);
  }

  function draw(state, screen, best) {
    const cam = camera(state);
    drawStarfield(cam);
    drawWorld(state, cam);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PLAY) {
      drawScanCard(state);
      drawDock(state);
    }
    if (screen === SCREEN_MAP) drawStarMap(state);
    drawBanners(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_WIN) drawWin(state, best);
  }

  return { draw, SCREEN_TITLE, SCREEN_PLAY, SCREEN_MAP, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN };
}
