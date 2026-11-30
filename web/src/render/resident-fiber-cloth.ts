// Upper-garment cues from the Tarkhan find. Use unposed body coordinates so
// the neckline and pleats stay attached to the garment as the torso bends.
export const fiberBodiceGLSL = `
float llFiberNeck(vec2 rest) {
  return .685 + min(.115, abs(rest.x) * 1.18);
}
float llFiberCoverage(vec2 rest) {
  return 1.0 - smoothstep(-.006, .006, rest.y - llFiberNeck(rest));
}
float llFiberBodice(vec2 rest) {
  float upper = smoothstep(.46, .56, rest.y);
  float pleat = 1.0 - upper * .24 * pow(.5 + .5 * cos(rest.x * 250.0), 2.0);
  float edge = rest.y - llFiberNeck(rest);
  float selvage = smoothstep(-.019, -.010, edge) * (1.0 - smoothstep(-.004, .002, edge));
  return pleat * (1.0 - selvage * .27);
}
`;

export const bastWeaveGLSL = `
float llBastWeave(vec2 uv) {
  vec2 thread = uv * vec2(132.0, 104.0);
  vec2 cell = floor(thread), local = fract(thread);
  float over = mod(cell.x + cell.y, 2.0);
  float warp = 1.0 - smoothstep(.22, .48, abs(local.x - .5));
  float weft = 1.0 - smoothstep(.22, .48, abs(local.y - .5));
  float relief = mix(weft, warp, over);
  float fiber = sin(cell.x * 4.173 + cell.y * 7.811) * .028;
  return .91 + relief * .15 + fiber;
}
`;
