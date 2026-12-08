# BitSet.js

[![NPM Package](https://img.shields.io/npm/v/bitset.svg?style=flat)](https://npmjs.org/package/bitset "View this project on npm")
[![MIT license](http://img.shields.io/badge/license-MIT-brightgreen.svg)](http://opensource.org/licenses/MIT)


BitSet.js is published as [`bitset`](https://www.npmjs.com/package/bitset). It implements arbitrary-length [bit arrays](http://en.wikipedia.org/wiki/Bit_array) and can also represent an infinite leading run of ones after complementing a value.

Use it for compact integer-indexed sets, masks wider than JavaScript's 32-bit bitwise operators, and immutable bitwise combinations. Use `Set<number>` when members are sparse, non-integer, or routinely enumerated, and use `BigInt` when a single finite integer plus native arithmetic is the primary representation.

## Examples

### Basic usage

```javascript
import BitSet from 'bitset';

let bs = new BitSet;
bs.set(128, 1); // Set bit at position 128
console.log(bs.toString(16)); // Print out a hex dump with one bit set
```

### Flipping bits

```javascript
let bs = new BitSet;
bs
  .flip(0, 62)
  .flip(29, 35);

let str = bs.toString();

if (str === "111111111111111111111111111000000011111111111111111111111111111") {
   console.log("YES!");
}
```

### Range Set

```javascript
let bs = new BitSet;
bs.setRange(10, 18, 1); // Set a 1 between 10 and 18, inclusive
```

### User permissions

If you want to store user permissions in your database and use BitSet for the bit twiddling, you can start with the following Linux-style snippet:
```javascript
let P_READ  = 2; // Bit pos
let P_WRITE = 1;
let P_EXEC  = 0;

let user = new BitSet;
user.set(P_READ); // Give read perms
user.set(P_WRITE); // Give write perms

let group = new BitSet(P_READ);
let world = new BitSet(P_EXEC);

console.log("0" + user.toString(8) + group.toString(8) + world.toString(8));
```

## Installation

You can install `BitSet.js` via npm:

```bash
npm install bitset
```

Or with yarn:

```bash
yarn add bitset
```

Alternatively, download or clone the repository:

```bash
git clone https://github.com/rawify/BitSet.js
```

## Usage

Include the `bitset.min.js` file in your project:

```html
<script src="path/to/bitset.min.js"></script>
<script>
  console.log(BitSet("1111"));
</script>
```

Or in a Node.js project:

```javascript
const BitSet = require('bitset');
```

or

```javascript
import BitSet from 'bitset';
```

Version 5.4.0 is implemented in strict TypeScript and has no runtime dependencies. It ships dedicated CommonJS, ES module, browser-global, browser-ESM, and generated TypeScript declaration entry points without declaring a minimum Node.js version.

| Environment | Entry point |
| --- | --- |
| CommonJS | `require('bitset')` |
| ES module | `import BitSet from 'bitset'` |
| Browser global | `dist/bitset.min.js` exposes `BitSet` |
| Browser ES module | `dist/bitset.min.mjs` |
| TypeScript | Generated declarations in `dist/` |

## Constructor

The default `BitSet` constructor accepts a single value of one the following types :

- String (malformed digits throw a `SyntaxError`)
  - Binary strings : `new BitSet("010101")`
  - Binary strings with prefix : `new BitSet("0b010101")`
  - Hexadecimal strings with prefix `new BitSet("0xaffe")`
- Array
  - The values of the array are the indices to be set to 1 : `new BitSet([1,12,9])`; `Infinity` sets every bit beyond the highest stored word
- [Uint8Array](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Uint8Array)
  - Little-endian bytes: byte `i` holds bits `8i … 8i+7` (the inverse of `toUint8Array()`)
- Number
  - A binary value: integers up to 2^53 − 1 keep all bits, negative int32 values keep their 32-bit pattern (`-1` is 32 ones)
- BitSet
  - A BitSet object, which get copied over


## Functions


The data type Mixed can be either a BitSet object, a String or an integer representing a native bitset with 31 bits.

Bit positions are zero-based, non-negative integer indices. `set()`, `setRange()`, `clear()`, `flip()` and the `…With()` operations mutate and return the receiver; bitwise operations such as `and()`, `or()`, `xor()`, `andNot()`, and `not()` return new instances.

An unbounded complement has infinitely many set bits: `cardinality()` and `msb()` return `Infinity`, while `toArray()` appends `Infinity` as a sentinel. Its bit-by-bit iterator is endless and therefore requires an explicit stopping condition. Use `slice(from, to)` first when a finite window is required.

## Performance

The implementation keeps packed 32-bit words in monomorphic JavaScript arrays with a single prototype, uses four-word population counts, bitwise loops unrolled by eight, `Math.clz32` bit extraction for enumeration and navigation, and direct range masks. Immutable operations allocate only their result and never mutate an operand; the `…With()` operations, the `…Cardinality()` counts, `intersects()` and `isSubsetOf()` allocate nothing. Non-power-of-two `toString()` bases divide several digits at a time.

For hot loops, prefer the allocation-free forms:

```javascript
acc.andWith(mask);                 // instead of acc = acc.and(mask)
const shared = a.andCardinality(b); // instead of a.and(b).cardinality()
for (let i = a.nextSetBit(0); i >= 0; i = a.nextSetBit(i + 1)) {
  // visit every set bit without building an array
}
a.forEach(i => { /* same, as a callback */ });
```

Run the reproducible comparison against the latest `fastbitset` release from npm with:

```bash
npm run benchmark
```

The benchmark covers construction, single-bit access, population count, enumeration, cloning, and immutable AND, OR, XOR, and AND-NOT operations. Results vary by JavaScript engine and hardware, so each operation is reported separately together with a geometric overall ratio.


### BitSet set(ndx[, value=1])

Mutable; Sets value 0 or 1 to index `ndx` of the bitset

int get(ndx)
---
Gets the value at index ndx

### BitSet setRange(from, to[, value=1])

Mutable; Helper function for set, to set the inclusive range `from..to` to a given value (`0`, `'0'` and `''` clear it)

### BitSet clear([from[, to]])

Mutable; Sets a portion of a given bitset to zero

- If no param is given, the whole bitset gets cleared
- If one param is given, the bit at this index gets cleared
- If two params are given, the range is cleared

### BitSet slice([from[, to]])

Immutable; Extracts a portion of a given bitset as a new bitset

- If no param is given, the bitset is getting cloned
- If one param is given, the index is used as offset (an infinite run of ones is kept)
- If two params are given, the inclusive range is returned as a new finite BitSet
- A negative `from` or `to < from` returns `null`

### BitSet flip([from[, to]])

Mutable; Toggles a portion of a given bitset

- If no param is given, the bitset is inverted
- If one param is given, the bit at the index is toggled
- If two params are given, the bits in the given range are toggled

### BitSet not()

Immutable; Calculates the bitwise complement

### BitSet and(Mixed x)

Immutable; Calculates the bitwise intersection of two bitsets

### BitSet or(Mixed x)

Immutable; Calculates the bitwise union of two bitsets

### BitSet xor(Mixed x)

Immutable; Calculates the bitwise xor between two bitsets

### BitSet andNot(Mixed x)

Immutable; Calculates the bitwise difference of two bitsets (this is not the nand operation!)

### BitSet andWith(Mixed x), orWith(Mixed x), xorWith(Mixed x), andNotWith(Mixed x)

Mutable; The same operations as `and()`, `or()`, `xor()` and `andNot()`, applied in place without allocating a new set. They return the receiver, so they can be chained.

### int andCardinality(Mixed x), orCardinality(Mixed x), xorCardinality(Mixed x), andNotCardinality(Mixed x)

Counts the bits of the combined set without creating it, e.g. `a.andCardinality(b) === a.and(b).cardinality()`. `Infinity` when the result is infinite.

### bool intersects(Mixed x)

Checks whether both sets share at least one bit

### bool isSubsetOf(Mixed x)

Checks whether every bit of this set is also set in `x`

### BitSet clone()

Immutable; Clones the actual object

### Array toArray()

Returns an array with all indexes set in the bitset; an infinite set ends with the sentinel `Infinity`

### forEach(callback)

Calls `callback(index)` for every set bit in ascending order without building an array. Throws a `RangeError` for infinite sets.

### Iterator indices([from=0])

Lazily yields every set index at or above `from` in ascending order (endless for infinite sets, so stop it yourself)

### Uint8Array toUint8Array([length])

Little-endian bytes (byte `i` holds bits `8i … 8i+7`); `new BitSet(bs.toUint8Array())` restores the set.

- Without `length`: bytes up to the most significant set bit. Throws a `RangeError` for infinite sets.
- With `length`: exactly that many bytes, truncated or padded with the set's fill bits, so infinite sets export as well (`new BitSet(5).not().toUint8Array(2)` is `[0xfa, 0xff]`).

### String toString([base=2])

Returns a string representation with respect to the base (2 to 36). Infinite sets print in two's complement: power-of-two bases show the endless run as a `...` prefix with four copies of the highest digit (`new BitSet(5).not().toString(16) === '...ffffa'`), other bases show the negative integer the set represents (`new BitSet(5).not().toString(10) === '-6'`, like `BigInt`).

### int cardinality()

Calculates the number of bits set

### int msb()

Calculates the most significant bit (the left most)

### int ntz()

Calculates the number of trailing zeros (zeros on the right). If all digits are zero, `Infinity` is returned, since BitSet.js is an arbitrary large bit vector implementation.

### int lsb()

Calculates the least significant bit (the right most). For the empty set it returns `0`, like an unset bit 0; use `ntz()` or `nextSetBit()` to tell the two apart.

### int nextSetBit([from=0]), nextClearBit([from=0])

Index of the lowest set (or clear) bit at or above `from`, or `-1` if there is none

### int previousSetBit(from), previousClearBit(from)

Index of the highest set (or clear) bit at or below `from`, or `-1` if there is none

### int rank(index)

Number of set bits below `index` (in `0 … index-1`); bits beyond the stored words count with the set's fill

### int select(k)

Index of the `k`-th set bit, counting from 0, or `-1` if the set has fewer bits. `rank(select(k)) === k`.

```javascript
const bs = new BitSet([3, 8, 20]);
bs.rank(10);   // 2: bits 3 and 8 lie below index 10
bs.select(1);  // 8: the second set bit
```

### bool isEmpty()

Checks if the bitset has all bits set to zero

### bool equals()

Checks if two bitsets are the same

### BitSet.fromBinaryString(str)

Alternative constructor to pass with a binary string

### BitSet.fromHexString(str)

Alternative constructor to pass a hex string

### BitSet.Random([n=32])

Create a random BitSet with a maximum length of n bits (uses `crypto.getRandomValues` when available)

## Iterator Interface

A `BitSet` object is iterable. The iterator yields every bit value (0 or 1) up to the most significant bit. If no bits are set, the iteration stops immediately. To visit only the positions of set bits, use `indices()`, `forEach()` or `nextSetBit()`.

```js
let bs = BitSet.Random(55);
for (let b of bs) {
  console.log(b);
} 
```

Note: If the bitset is inverted so that all leading bits are 1, the iterator must be stopped by the user!


## Building the library

After cloning the Git repository run:

```bash
npm install
npm run build
```

## Run a test

Testing the source against the shipped test suite is as easy as

```bash
npm run test
```

## Copyright and Licensing

Copyright (c) 2026, [Robert Eisele](https://raw.org/)
Licensed under the MIT license.
