/* Shore normals: the compass bearing each beach FACES, from the sand out to sea.

   Derived, not guessed. For each beach:
   1. Its shoreline comes from web/data/zones-geometry.json (zones and
      provisional), the OSM coastline offset 25 m seaward.
   2. The shore's run is the principal axis of those points, in local metres
      (equirectangular about the beach's mean latitude), so a curved beach is
      not judged by one chord.
   3. Of the two perpendiculars, the normal is the one that points toward the
      beach's offshore line in web/data/coast-bands.geojson, which is drawn on
      the sea side by construction.

   The bearings are recorded in web/seastate.js (CGSea.normals); the test
   tools/tests/sea-tiles.test.mjs recomputes them here and fails if they drift.
   Run `node tools/shore_normals.mjs` to print them. */
import {readFileSync} from 'node:fs';

const R = 6371008.8, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const norm360 = b => ((b % 360) + 360) % 360;

function local(points, lat0) {
  const k = Math.cos(rad(lat0));
  return points.map(([lat, lon]) => [rad(lon) * R * k, rad(lat) * R]);   // [east, north]
}
export function shoreNormal(shore, offshore) {
  const lat0 = shore.reduce((s, p) => s + p[0], 0) / shore.length;
  const xy = local(shore, lat0), off = local(offshore, lat0);
  const mx = xy.reduce((s, p) => s + p[0], 0) / xy.length, my = xy.reduce((s, p) => s + p[1], 0) / xy.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of xy) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);          // principal axis, from east
  const ax = Math.cos(theta), ay = Math.sin(theta);
  const ox = off.reduce((s, p) => s + p[0], 0) / off.length - mx;
  const oy = off.reduce((s, p) => s + p[1], 0) / off.length - my;
  let nx = -ay, ny = ax;                                         // one perpendicular
  if (nx * ox + ny * oy < 0) { nx = -nx; ny = -ny; }             // toward the sea
  return Math.round(norm360(deg(Math.atan2(nx, ny))));           // compass: from north, clockwise
}
export function computeNormals(root = new URL('../web/data/', import.meta.url)) {
  const geometry = JSON.parse(readFileSync(new URL('zones-geometry.json', root), 'utf8'));
  const bands = JSON.parse(readFileSync(new URL('coast-bands.geojson', root), 'utf8'));
  const lines = {...geometry.zones, ...geometry.provisional};
  const out = {};
  for (const [id, shore] of Object.entries(lines)) {
    const offshore = bands.features.find(f => f.properties.id === id && f.properties.kind === 'offshore');
    if (!offshore || !shore?.length) continue;
    // GeoJSON is [lon, lat]; the zone lines are [lat, lon].
    out[id] = shoreNormal(shore, offshore.geometry.coordinates.map(([lon, lat]) => [lat, lon]));
  }
  return out;
}
if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  console.log(JSON.stringify(computeNormals(), null, 2));
}
