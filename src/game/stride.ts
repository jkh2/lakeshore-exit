// Distances are measured along the local -Z axis. An out-and-back walk has
// a continuous position even when its phase wraps or the replay rewinds.
export function along(t: number, speed: number, span: number, phase: number, returning: boolean) {
  if (!speed) return 0;
  const period = returning ? 2 * span : span;
  const s = (t * speed + phase) % period;
  return s > span ? 2 * span - s : s;
}

// Two equal length links in a vertical plane. Positive forward is the direction
// of travel. The bend sign selects a knee (+1) or an elbow (-1).
export function joint(
  h: number,
  f: number,
  y: number,
  z: number,
  length: number,
  sign: number,
  out: { y: number; f: number },
) {
  const dy = y - h,
    df = z - f;
  const dist = Math.max(0.00001, Math.hypot(dy, df));
  const spread = (Math.sqrt(Math.max(0, length * length - dist * dist * 0.25)) * sign) / dist;
  out.y = (y + h) * 0.5 + df * spread;
  out.f = (z + f) * 0.5 - dy * spread;
  return out;
}
