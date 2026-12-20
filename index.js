"use strict";

const LIMITS = Object.freeze({
  maxPositions: 1_000_000,
  maxStride: 100_000,
  maxModuli: 10_000,
  maxOutputCells: 2_000_000,
  maxPositionModulusPairs: 50_000_000,
});

function positiveSafeInteger(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(name + " must be a positive safe integer");
  }
  return value;
}

function readPositionGroups(positions, count, period, stride) {
  const seen = new Set();
  const groups = Array.from({ length: stride }, () => []);
  for (let i = 0; i < count; i++) {
    if (!Object.hasOwn(positions, i)) {
      throw new TypeError("positions must be a dense array");
    }
    const x = positions[i];
    if (!Number.isSafeInteger(x) || x < 0 || x >= period) {
      throw new RangeError("positions[" + i + "] must be a safe integer in [0, period)");
    }
    if (seen.has(x)) throw new RangeError("duplicate position: " + x);
    seen.add(x);
    groups[x % stride].push(x);
  }
  return groups;
}

function readModuli(input) {
  if (!Array.isArray(input)) throw new TypeError("moduli must be an array");
  const count = input.length;
  if (count > LIMITS.maxModuli) throw new RangeError("too many moduli");
  const moduli = [];
  const seen = new Set();
  for (let j = 0; j < count; j++) {
    if (!Object.hasOwn(input, j)) throw new TypeError("moduli must be a dense array");
    const modulus = positiveSafeInteger(input[j], "moduli[" + j + "]");
    if (seen.has(modulus)) throw new RangeError("duplicate modulus: " + modulus);
    seen.add(modulus);
    moduli.push(modulus);
  }
  return moduli;
}

function checkedProduct(a, b) {
  const product = a * b;
  if (!Number.isSafeInteger(product)) {
    throw new RangeError("scaled maximum exceeds Number.MAX_SAFE_INTEGER");
  }
  return product;
}

/**
 * Return exact residue profiles for every possible deleted stride class.
 * The r-th output excludes the original positions with x % stride === r.
 */
function profileAfterResidueDeletion(positions, options) {
  if (!Array.isArray(positions)) throw new TypeError("positions must be an array");
  const positionCount = positions.length;
  if (positionCount > LIMITS.maxPositions) throw new RangeError("too many positions");
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("options must be an object");
  }
  for (const key of Reflect.ownKeys(options)) {
    if (key !== "period" && key !== "stride" && key !== "moduli") {
      throw new TypeError("options accepts only period, stride, and moduli");
    }
  }
  for (const key of ["period", "stride", "moduli"]) {
    if (!Object.hasOwn(options, key)) throw new TypeError("missing option: " + key);
  }
  const period = positiveSafeInteger(options.period, "period");
  const stride = positiveSafeInteger(options.stride, "stride");
  const moduli = readModuli(options.moduli);
  if (stride > LIMITS.maxStride) throw new RangeError("stride exceeds the output limit");
  if (stride * Math.max(1, moduli.length) > LIMITS.maxOutputCells) {
    throw new RangeError("too many output cells");
  }
  if (positionCount * moduli.length > LIMITS.maxPositionModulusPairs) {
    throw new RangeError("too many position-modulus pairs");
  }

  const groups = readPositionGroups(positions, positionCount, period, stride);
  const residues = groups.map(group => ({
    remainingCount: positionCount - group.length,
    maxima: new Array(moduli.length),
    scaledMaxima: new Array(moduli.length),
  }));

  for (let j = 0; j < moduli.length; j++) {
    const modulus = moduli[j];
    const counts = new Map();
    const histogram = new Uint32Array(positionCount + 1);
    const groupBuckets = new Array(stride);
    let top = 0;

    // Compress each deletion group into exact bucket decrements.
    for (let r = 0; r < stride; r++) {
      const group = groups[r];
      if (group.length === 0) continue;
      const decrements = new Map();
      for (const x of group) {
        const key = x % modulus;
        decrements.set(key, (decrements.get(key) || 0) + 1);
      }
      groupBuckets[r] = decrements;
      for (const [key, decrement] of decrements) {
        const count = (counts.get(key) || 0) + decrement;
        counts.set(key, count);
        if (count > top) top = count;
      }
    }
    for (const count of counts.values()) histogram[count]++;

    // Only positive counts occur in the histogram. Its largest occupied bin
    // is the maximum cardinality of a bucket; zero is the empty convention.
    for (let r = 0; r < stride; r++) {
      const decrements = groupBuckets[r];
      let highest = top;
      if (decrements !== undefined) {
        for (const [key, decrement] of decrements) {
          const before = counts.get(key);
          const after = before - decrement;
          histogram[before]--;
          if (after > 0) histogram[after]++;
        }
        while (highest > 0 && histogram[highest] === 0) highest--;
        for (const [key, decrement] of decrements) {
          const before = counts.get(key);
          const after = before - decrement;
          if (after > 0) histogram[after]--;
          histogram[before]++;
        }
      }
      residues[r].maxima[j] = highest;
      residues[r].scaledMaxima[j] = checkedProduct(modulus, highest);
    }
  }

  return { period, stride, moduli, residues };
}

module.exports = Object.freeze({ profileAfterResidueDeletion, LIMITS });
