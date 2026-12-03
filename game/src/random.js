// Midnight Asphalt — deterministic random numbers.
// One job: a small seeded RNG so staged screenshots reproduce exactly.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The game's live RNG. Shots mode re-seeds it from the URL (?seed=1)
// before anything random happens; normal play seeds it from the clock.
export const rng = {
  fn: mulberry32((Date.now() ^ 0x9e3779b9) >>> 0),
  seed(value) {
    this.fn = mulberry32(value >>> 0);
  },
  next() {
    return this.fn();
  },
  range(min, max) {
    return min + this.fn() * (max - min);
  },
  pick(list) {
    return list[Math.floor(this.fn() * list.length)];
  },
};
