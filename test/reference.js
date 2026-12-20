"use strict";

// A deliberately straightforward reference. For each deletion residue and
// modulus, rescan all input points and independently count remaining buckets.
const MAX = BigInt(Number.MAX_SAFE_INTEGER);

function naiveProfile(positions, options) {
  const { period, stride, moduli } = options;
  const xs = positions.map(x => BigInt(x));
  const step = BigInt(stride);
  const divisors = moduli.map(g => BigInt(g));
  const residues = [];
  for (let r = 0; r < stride; r++) {
    const residue = BigInt(r);
    const keep = xs.filter(x => x % step !== residue);
    const maxima = [];
    const scaledMaxima = [];
    for (const modulus of divisors) {
      const counts = new Map();
      for (const x of keep) {
        const key = (x % modulus).toString();
        counts.set(key, (counts.get(key) || 0n) + 1n);
      }
      let top = 0n;
      for (const value of counts.values()) if (value > top) top = value;
      const scaled = top * modulus;
      if (scaled > MAX) throw new RangeError("reference scaled product overflow");
      maxima.push(Number(top));
      scaledMaxima.push(Number(scaled));
    }
    residues.push({ remainingCount: keep.length, maxima, scaledMaxima });
  }
  return { period, stride, moduli: moduli.slice(), residues };
}

module.exports = { naiveProfile };
