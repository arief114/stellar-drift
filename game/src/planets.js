// Planet: the five original star systems of the Pelita Cluster. Each system has a star,
// 2-3 planets with one of the three resources, one anomaly, one station, and (in some)
// an asteroid belt or a radiation storm. Orbit angles come from the seeded RNG, so the
// same seed always builds the same cluster.

export const CLUSTER_NAME = 'Gugus Pelita';

const PLANET_DEFS = [
  {
    id: 'pelita', name: 'Pelita', star: 'Pelita', starColor: '#ffd166', starR: 64,
    map: { x: 0, y: 0 }, station: 'Mercusuar',
    planets: [
      { name: 'Danau', kind: 'rock', color: '#b08968', radius: 34, orbitR: 330, orbitSpeed: 0.016, resource: 'titanium' },
      { name: 'Layang', kind: 'gas', color: '#7ec8c9', radius: 46, orbitR: 560, orbitSpeed: 0.011, resource: 'he3' },
      { name: 'Sinar', kind: 'crystal', color: '#c792ea', radius: 30, orbitR: 800, orbitSpeed: 0.008, resource: 'crystal' },
    ],
    anomaly: { name: 'Sinyal Lama', kind: 'signal', x: -720, y: 430, text: 'Sinyal radio tua dari era penjelajah pertama — isinya peta sistem tetangga.' },
    belt: { radius: 980, count: 26 },
    storm: null,
  },
  {
    id: 'aruna', name: 'Aruna', star: 'Aruna', starColor: '#ff9f43', starR: 58,
    map: { x: 430, y: -260 }, station: 'Dermaga Aruna',
    planets: [
      { name: 'Aruna I', kind: 'desert', color: '#d9a066', radius: 36, orbitR: 310, orbitSpeed: 0.017, resource: 'titanium' },
      { name: 'Aruna II', kind: 'ice', color: '#a8d8ea', radius: 32, orbitR: 520, orbitSpeed: 0.012, resource: 'he3' },
      { name: 'Aruna III', kind: 'rock', color: '#8d99ae', radius: 28, orbitR: 760, orbitSpeed: 0.009, resource: 'titanium' },
    ],
    anomaly: { name: 'Bangkai Kapal', kind: 'wreck', x: 660, y: 390, text: 'Bangkai kapal kargo tua — masih ada Titanium yang bisa diselamatkan.' },
    belt: { radius: 900, count: 22 },
    storm: null,
  },
  {
    id: 'svara', name: 'Svara', star: 'Svara', starColor: '#6fb7ff', starR: 60,
    map: { x: -380, y: -300 }, station: 'Pelabuhan Svara',
    planets: [
      { name: 'Svara Prime', kind: 'ocean', color: '#4d9de0', radius: 40, orbitR: 340, orbitSpeed: 0.015, resource: 'crystal' },
      { name: 'Svara Minor', kind: 'rock', color: '#9c6644', radius: 28, orbitR: 580, orbitSpeed: 0.010, resource: 'titanium' },
    ],
    anomaly: { name: 'Menara Svara', kind: 'relic', x: -640, y: -430, text: 'Menara alien yang berdenyut pelan — di dalamnya ada pecahan Kristal Pelita.' },
    belt: null,
    storm: { x: 320, y: 320, r: 180 },
  },
  {
    id: 'kirana', name: 'Kirana', star: 'Kirana', starColor: '#c792ea', starR: 56,
    map: { x: 300, y: 330 }, station: 'Pos Kirana',
    planets: [
      { name: 'Kirana B', kind: 'crystal', color: '#b388eb', radius: 34, orbitR: 330, orbitSpeed: 0.016, resource: 'crystal' },
      { name: 'Kirana C', kind: 'gas', color: '#e0aaff', radius: 44, orbitR: 600, orbitSpeed: 0.011, resource: 'he3' },
    ],
    anomaly: { name: 'Gerbang Kuno', kind: 'gate', x: 720, y: -390, text: 'Gerbang melingkar yang tidak bergerak — star map-mu kini menandai rute slingshot.' },
    belt: { radius: 820, count: 34 },
    storm: null,
  },
  {
    id: 'bayu', name: 'Bayu', star: 'Bayu', starColor: '#ff6b5e', starR: 52,
    map: { x: -330, y: 350 }, station: 'Pos Bayu',
    planets: [
      { name: 'Bayu I', kind: 'volcanic', color: '#e07a5f', radius: 36, orbitR: 310, orbitSpeed: 0.017, resource: 'titanium' },
      { name: 'Bayu II', kind: 'ice', color: '#caf0f8', radius: 30, orbitR: 540, orbitSpeed: 0.012, resource: 'he3' },
    ],
    anomaly: { name: 'Artefak Pelita', kind: 'artifact', x: -690, y: 310, text: 'ARTEFAK PELITA — jantung gugus ini. Bawa pulang dan gugus terpetakan.' },
    belt: null,
    storm: { x: -520, y: 210, r: 220 },
  },
];

export const RESOURCE_INFO = {
  he3: { label: 'Helium-3', short: 'HE-3', color: '#4fd1c5', note: 'bahan bakar — mining 1 unit = +8 fuel' },
  titanium: { label: 'Titanium', short: 'TITAN', color: '#d7dee8', note: 'mata uang stasiun — tukar upgrade' },
  crystal: { label: 'Kristal Pelita', short: 'KRISTAL', color: '#c792ea', note: 'skor +100 per unit' },
};

/** Build the cluster from a seeded RNG: orbit angles and asteroid placement are fixed per seed. */
export function buildSystems(rng) {
  return PLANET_DEFS.map((def, index) => {
    const planets = def.planets.map((p) => ({
      ...p,
      angle: rng() * Math.PI * 2,
      x: 0, y: 0,
      scanned: false,
      mined: 0,
      amount: 5,
    }));
    const stationAngle = rng() * Math.PI * 2;
    return {
      id: def.id,
      index,
      name: def.name,
      star: def.star,
      starColor: def.starColor,
      starR: def.starR,
      map: def.map,
      station: {
        name: def.station,
        x: Math.cos(stationAngle) * 210,
        y: Math.sin(stationAngle) * 210,
        radius: 30,
      },
      planets,
      anomaly: { ...def.anomaly, radius: 26, found: false },
      belt: def.belt ? { radius: def.belt.radius, rocks: [] } : null,
      storm: def.storm ? { ...def.storm, drift: rng() * Math.PI * 2 } : null,
      charted: false,
      visited: index === 0,
      beltCount: def.belt ? def.belt.count : 0,
    };
  });
}

/** A planet's current position (planets orbit their star). */
export function planetPosition(planet, time) {
  const a = planet.angle + planet.orbitSpeed * time;
  return { x: Math.cos(a) * planet.orbitR, y: Math.sin(a) * planet.orbitR };
}
