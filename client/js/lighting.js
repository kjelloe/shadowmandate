// client/js/lighting.js — where the lights stand (specs/10, 5.2).
//
// THE KEY LIGHT TURNS WITH THE CAMERA. The four views show four different pairs
// of walls. A light that stood still lit two of those pairs from behind, and the
// order of brightness (paving, road, walls, roofs, people) turned over with the
// view. So a light's place is an angle from the camera, not a point on the map.

// `elevation` and `offset` in degrees; offset 0 is the camera's own side.
export function lightFrom({ elevation, offset }, azimuth) {
  const up = (elevation * Math.PI) / 180, at = azimuth + (offset * Math.PI) / 180;
  return [Math.sin(at) * Math.cos(up), Math.sin(up), Math.cos(at) * Math.cos(up)];
}
