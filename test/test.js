"use strict";

const { profileAfterResidueDeletion: profile, LIMITS } = require("../");
const { naiveProfile } = require("./reference.js");

const stats = {
  namedTests: [],
  assertions: 0,
  randomCases: 0,
  exhaustiveCases: 0,
  seed: 104729,
};

function test(name, body) {
  body();
  stats.namedTests.push(name);
}

function equal(actual, expected, label) {
  stats.assertions++;
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(label + ": expected " + e + ", got " + a);
}

function throws(fn, Type, part) {
  stats.assertions++;
  try { fn(); } catch (error) {
    if (!(error instanceof Type) || (part !== undefined && !error.message.includes(part))) {
      throw new Error("unexpected validation error: " + error.message);
    }
    return;
  }
  throw new Error("expected " + Type.name + (part ? " with " + part : ""));
}

function agrees(positions, options, label) {
  const reference = naiveProfile(positions, options);
  const observed = profile(positions, options);
  equal(observed, reference, label);
  return observed;
}

test("public example and output ordering", () => {
  const opt = { period: 10, stride: 2, moduli: [2, 3, 4] };
  const result = agrees([0, 1, 3, 7], opt, "public example vs BigInt reference");
  equal(result, {
    period: 10, stride: 2, moduli: [2, 3, 4],
    residues: [
      { remainingCount: 3, maxima: [3, 2, 2], scaledMaxima: [6, 6, 8] },
      { remainingCount: 1, maxima: [1, 1, 1], scaledMaxima: [2, 3, 4] },
    ],
  }, "hand-checked public example");
  agrees([0, 1, 3, 7], { ...opt, moduli: [4, 2, 3] }, "query order");
});

test("empty set, empty query list, all removed and absent classes", () => {
  equal(agrees([], { period: 17, stride: 3, moduli: [2, 5] }, "empty set").residues,
    Array.from({ length: 3 }, () => ({ remainingCount: 0, maxima: [0, 0], scaledMaxima: [0, 0] })),
    "explicit empty buckets");
  equal(agrees([1, 3], { period: 5, stride: 2, moduli: [] }, "no moduli").residues, [
    { remainingCount: 2, maxima: [], scaledMaxima: [] },
    { remainingCount: 0, maxima: [], scaledMaxima: [] },
  ], "output when no moduli are queried");
  agrees([0, 1, 2, 3], { period: 4, stride: 1, moduli: [1, 2] }, "delete every point");
  agrees([0, 2, 4, 6, 8], { period: 9, stride: 4, moduli: [3, 7] }, "absent deletion classes");
  agrees([0], { period: 1, stride: 3, moduli: [1, 2] }, "unit period");
});

test("prime and composite periods, nondivisors, and input remains unchanged", () => {
  const positions = Object.freeze([12, 0, 3, 7, 10]);
  const moduli = Object.freeze([11, 4, 6]);
  const opt = Object.freeze({ period: 13, stride: 5, moduli });
  const result = agrees(positions, opt, "prime period");
  equal(positions, [12, 0, 3, 7, 10], "position input untouched");
  equal(moduli, [11, 4, 6], "modulus input untouched");
  equal(result, profile(positions.slice().reverse(), opt), "permuting positions preserves the result");
  agrees([0, 2, 5, 6, 11], { period: 12, stride: 7, moduli: [4, 13, 15] }, "composite period");
  agrees([0, 4], { period: 5, stride: 17, moduli: [9, 2] }, "stride greater than period");
});

test("reject duplicate, sparse, noninteger, and out-of-range positions", () => {
  const opt = { period: 10, stride: 2, moduli: [1, 3] };
  for (const bad of [new Set([1]), new Uint8Array(2), "4", null]) throws(() => profile(bad, opt), TypeError);
  throws(() => profile([3, 1, 3], opt), RangeError, "duplicate position");
  throws(() => profile([0, -0], opt), RangeError, "duplicate position");
  throws(() => profile(new Array(2), opt), TypeError, "dense");
  for (const bad of [-1, 10, 11, 1.5, Infinity, -Infinity, NaN, 1n, "1", undefined]) {
    throws(() => profile([bad], opt), RangeError, "in [0, period)");
  }
});

test("reject malformed option objects, stride, period, and modulus queries", () => {
  const opt = { period: 10, stride: 2, moduli: [1, 3] };
  for (const bad of [null, [], 2, undefined]) throws(() => profile([], bad), TypeError);
  throws(() => profile([], { ...opt, labels: [] }), TypeError, "accepts only");
  throws(() => profile([], { period: 10, moduli: [2] }), TypeError, "missing option: stride");
  throws(() => profile([], Object.create(opt)), TypeError, "missing option");
  for (const bad of [0, -2, Infinity, NaN, 1.5, Number.MAX_SAFE_INTEGER + 1, "2", 2n]) {
    throws(() => profile([], { ...opt, period: bad }), RangeError, "period");
    throws(() => profile([], { ...opt, stride: bad }), RangeError, "stride");
    throws(() => profile([], { ...opt, moduli: [bad] }), RangeError, "moduli[0]");
  }
  throws(() => profile([], { ...opt, moduli: [2, 3, 2] }), RangeError, "duplicate modulus");
  throws(() => profile([], { ...opt, moduli: new Array(1) }), TypeError, "dense");
  throws(() => profile([], { ...opt, moduli: 2 }), TypeError, "moduli");
});

test("32-bit boundaries and exact safe-integer scaling", () => {
  const max = Number.MAX_SAFE_INTEGER;
  const result = agrees([0, 2 ** 32 + 5, 2 ** 40 + 27, 2 ** 52 + 61, max - 1], {
    period: max, stride: 3, moduli: [7, 2 ** 31 + 11, 2 ** 32 + 1, max],
  }, "safe high-bit coordinates and histogram keys");
  equal(result.residues[0].scaledMaxima[3], max, "maximum safe integer returned exactly");
  equal(result.residues[0].maxima[3], 1, "large query buckets remain distinct");
  agrees([5, 5 + (2 ** 31 + 1)], { period: 2 ** 32, stride: 3, moduli: [2 ** 31 + 1] },
    "weighted result exceeds unsigned 32-bit");
  const g = 2 ** 52;
  const large = { period: max, stride: 3, moduli: [g] };
  throws(() => profile([0, g], large), RangeError, "scaled maximum exceeds");
  throws(() => naiveProfile([0, g], large), RangeError, "reference scaled product overflow");
  equal(agrees([0, g], { ...large, stride: 1 }, "no false overflow for all removed").residues[0].scaledMaxima,
    [0], "only output products need fit in a safe integer");
});

test("counts above 16-bit storage boundary", () => {
  const points = Array.from({ length: 70_000 }, (_, i) => 2 * i);
  const result = agrees(points, { period: 140_000, stride: 2, moduli: [1, 3] }, "large exact counts");
  equal(result.residues[1].remainingCount, 70_000, "remaining count above 65535");
  equal(result.residues[1].maxima[0], 70_000, "histogram maximum above 65535");
  equal(result.residues[0].maxima, [0, 0], "restore/delete full group");
});

test("resource bounds are rejected before large profiling work", () => {
  const opt = { period: 1, stride: 1, moduli: [] };
  throws(() => profile(new Array(LIMITS.maxPositions + 1), opt), RangeError, "too many positions");
  throws(() => profile([], { ...opt, moduli: new Array(LIMITS.maxModuli + 1) }), RangeError, "too many moduli");
  throws(() => profile([], { ...opt, stride: LIMITS.maxStride + 1 }), RangeError, "stride exceeds");
  throws(() => profile([], { ...opt, stride: LIMITS.maxStride, moduli: Array.from({ length: 21 }, (_, i) => i + 1) }),
    RangeError, "too many output cells");
  throws(() => profile(Array.from({ length: 10_001 }, (_, i) => i), {
    period: 10_001, stride: 1, moduli: Array.from({ length: 5_000 }, (_, i) => i + 1),
  }), RangeError, "too many position-modulus pairs");
});

test("exhaustive subsets up to seven positions", () => {
  for (let period = 1; period <= 7; period++) {
    const moduli = Array.from(new Set([1, 2, 3, period + 1]));
    for (let mask = 0; mask < 2 ** period; mask++) {
      const positions = [];
      for (let x = 0; x < period; x++) if (Math.floor(mask / (2 ** x)) % 2 === 1) positions.push(x);
      for (const stride of [1, 2, period, period + 1]) {
        agrees(positions, { period, stride, moduli }, "small exhaustive period " + period + " mask " + mask);
        stats.exhaustiveCases++;
      }
    }
  }
});

test("deterministic randomized exact comparison", () => {
  let s = stats.seed;
  function next(limit) {
    s = (s * 48271) % 2147483647;
    return s % limit;
  }
  const periods = [1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 13, 17, 19, 24, 25, 29, 31, 35, 36, 49, 64, 71, 83];
  for (let trial = 0; trial < 2400; trial++) {
    const period = periods[next(periods.length)];
    const stride = 1 + next(2 * period + 5);
    const positions = [];
    for (let x = 0; x < period; x++) if (next(9) < (trial % 10)) positions.push(x);
    if (trial % 3 === 0) positions.reverse();
    const requested = next(8);
    const moduli = new Set();
    while (moduli.size < requested) moduli.add(1 + next(period * 2 + 11));
    agrees(positions, { period, stride, moduli: Array.from(moduli) }, "seed " + stats.seed + " trial " + trial);
    stats.randomCases++;
  }
});

module.exports = stats;
console.log(JSON.stringify(stats));
