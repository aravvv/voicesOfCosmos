// Motion that explains something, and nothing else.
//
// Everything that moves on this page is showing a change in the data: a number
// travelling from one reading to the next, a dot crossing the map, a lap
// filling in as the music plays it. Nothing loops for decoration, nothing moves
// while someone is reading a paragraph, and a reader who has asked their system
// for less motion gets every change instantly instead.

/** Does this reader want motion? Their system setting decides, not us. */
export function motionAllowed() {
  if (typeof matchMedia !== 'function') return true;
  try {
    return !matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (error) {
    return true;
  }
}

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

/**
 * Move a number from the last reading to this one, so the change is visible
 * rather than a jump. Returns a cancel function; cancelling lands on the final
 * value rather than leaving a half-counted one.
 */
export function countTo(node, from, to, { ms = 700, format = (value) => String(Math.round(value)) } = {}) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to || !motionAllowed()) {
    node.textContent = format(to);
    return () => {};
  }

  let cancelled = false;
  let frame = 0;
  const started = performance.now();

  const tick = (now) => {
    if (cancelled) return;
    const progress = Math.min(1, (now - started) / ms);
    node.textContent = format(from + (to - from) * easeOut(progress));
    if (progress < 1) frame = requestAnimationFrame(tick);
  };

  frame = requestAnimationFrame(tick);

  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
    node.textContent = format(to);
  };
}

/** Run a one-shot CSS animation by class, and take the class off when it ends. */
export function pulse(node, className = 'fresh') {
  if (!node || !motionAllowed()) return;
  node.classList.remove(className);
  // Reading the class list back restarts the animation on a repeated update.
  void node.offsetWidth;
  node.classList.add(className);
  node.addEventListener('animationend', () => node.classList.remove(className), { once: true });
}
