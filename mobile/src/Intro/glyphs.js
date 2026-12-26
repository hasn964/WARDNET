// The wordmark drawn as straight strokes (a bold geometric sans), and the characters of the digital rain.
export const NAME = 'WARDNET';

// each letter is a set of paths through [x, y] points in a 10 x 14 box
const LETTERS = {
  W: [[[0, 0], [2.5, 14], [5, 4], [7.5, 14], [10, 0]]],
  A: [[[0, 14], [5, 0], [10, 14]], [[2, 9], [8, 9]]],
  R: [[[0, 14], [0, 0], [7, 0], [10, 2.5], [10, 5], [7, 7.5], [0, 7.5]], [[5.5, 7.5], [10, 14]]],
  D: [[[0, 0], [5.5, 0], [10, 4], [10, 10], [5.5, 14], [0, 14], [0, 0]]],
  N: [[[0, 14], [0, 0], [10, 14], [10, 0]]],
  E: [[[9.5, 0], [0, 0], [0, 14], [9.5, 14]], [[0, 7], [8, 7]]],
  T: [[[0, 0], [10, 0]], [[5, 0], [5, 14]]],
};
const ADVANCE = 14.5; // letter width plus the space after it

export const WIDTH = (NAME.length - 1) * ADVANCE + 10;
export const HEIGHT = 14;
export const STROKE = 1.9;

/** Every straight stroke of the word as [x1, y1, x2, y2]. */
export const SEGMENTS = [...NAME].flatMap((letter, i) => LETTERS[letter].flatMap((path) =>
  path.slice(1).map(([x, y], n) => [path[n][0] + i * ADVANCE, path[n][1], x + i * ADVANCE, y])));

/** Evenly spaced [x, y] points along the strokes, where the characters gather. */
export const POINTS = (() => {
  const seen = new Map();
  for (const [x1, y1, x2, y2] of SEGMENTS) {
    const steps = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 2.5));
    for (let n = 0; n <= steps; n++) {
      const p = [x1 + ((x2 - x1) * n) / steps, y1 + ((y2 - y1) * n) / steps];
      seen.set(p.map((v) => v.toFixed(1)).join(), p); // strokes share their corners
    }
  }
  return [...seen.values()];
})();

// binary twice so 0 and 1 dominate
const CHARSET = '01010101ABCDEFGHJKLMNPQRSTUVWXYZ23456789{}[]<>/\\*+=;:#$%&';
export const randomChar = () => CHARSET[Math.floor(Math.random() * CHARSET.length)];
