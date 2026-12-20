# residue-deletion-profile

An exact, dependency-free Node.js utility for profiling a finite set of integer positions after deleting each residue class of a stride. It returns both the largest remaining bucket for each queried modulus and that cardinality multiplied by the modulus.

## Usage

```js
const { profileAfterResidueDeletion } = require("./");

const result = profileAfterResidueDeletion([0, 1, 3, 7], {
  period: 10,
  stride: 2,
  moduli: [2, 3, 4],
});

console.log(result.residues);
// [
//   { remainingCount: 3, maxima: [3, 2, 2], scaledMaxima: [6, 6, 8] },
//   { remainingCount: 1, maxima: [1, 1, 1], scaledMaxima: [2, 3, 4] }
// ]
```

For index `r`, remove exactly the positions `x` with `x % stride === r`, retaining all other positions. For each queried modulus, count the remaining positions in each congruence bucket; `maxima` contains the largest bucket size, and `scaledMaxima[j]` is `moduli[j] * maxima[j]`. Empty remaining sets have maximum zero. The output is in residue order, then in the supplied modulus order. An empty modulus list returns remaining counts with empty vectors.

`period` is the exclusive upper bound on positions, not an additional reduction. Positive strides and moduli need not divide the period; a modulus may exceed it. Inputs must be dense JavaScript arrays. Positions must be unique safe integers in `[0, period)`, and queried moduli must be distinct positive safe integers. The period and stride must each be a positive safe integer. Number outputs are exact; if a returned scaled maximum would exceed `Number.MAX_SAFE_INTEGER`, the call throws `RangeError` rather than rounding or returning a partial result. Inputs are not mutated.

The exported `LIMITS` object documents fixed resource limits: up to 1,000,000 positions, stride 100,000, 10,000 moduli, 2,000,000 residue-by-query cells, and 50,000,000 position-by-query pairs. These limits prevent oversized work or output and are not mathematical restrictions.

## How it works

The algorithm groups positions by the residue deleted. For each queried modulus, it constructs a baseline count for every occupied bucket and a histogram of positive bucket counts. It temporarily moves exactly the affected histogram entries for each deletion group, reads the largest surviving count, then restores those entries before processing the next residue. Empty buckets need not be allocated. The inputs may be near the safe-integer limit; bucket keys stay as Numbers and are never truncated to 32 bits.

For `n` positions, stride `s`, and `k` queried moduli, expected work is `O(n + s + k(n + s))` with ordinary hash-map operations, including the `O(sk)` output. For each modulus, the total decrease in the scanned maximum across the separate deletion operations is at most `n`: each decrease requires at least that many points deleted from a globally maximal bucket, and deletion groups are disjoint. Additional working storage excluding the returned value is `O(n+s)`.

## Tests

Run `npm test` on Node.js 18 or later. No installation of dependencies is required. The test suite includes a separate straightforward BigInt counting reference, deterministic randomized synthetic cases, and validation and large-integer edge cases. The package supports the CommonJS API and ships TypeScript declarations.

Released under the MIT license. Original implementation and tests prepared with AI assistance.
