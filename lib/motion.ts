// Runs `step` once a frame for `ms`, eased in and out; at once where the system asks for less motion.
// Starting a new tween on the same handle stops the one before.
export function tween(
  handle: { frame: number },
  ms: number,
  step: (e: number, done: boolean) => void,
) {
  cancelAnimationFrame(handle.frame);
  if (
    ms <= 0 ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  ) {
    handle.frame = requestAnimationFrame(() => step(1, true));
    return;
  }
  let t0 = 0;
  const frame = (t: number) => {
    if (!t0) t0 = t;
    const u = Math.min(1, (t - t0) / ms),
      e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
    step(e, u >= 1);
    if (u < 1) handle.frame = requestAnimationFrame(frame);
  };
  handle.frame = requestAnimationFrame(frame);
}
