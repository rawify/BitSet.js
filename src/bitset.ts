/**
 * @license BitSet v5.4.0 12/8/2026
 * https://raw.org/software/libraries/bitset-js/
 *
 * Copyright (c) 2026, Robert Eisele (https://raw.org/)
 * Licensed under the MIT license.
 **/

/** Bits per storage word. */
const WORD_BITS = 32;

/** log2(WORD_BITS): `index >>> WORD_LOG` is the word of a bit index. */
const WORD_LOG = 5;

/** `index & WORD_MASK` is the bit offset inside its word. */
const WORD_MASK = 31;

export type BitSetInput = string | number | number[] | Uint8Array | BitSet | ReadOnlyBitSet | null;

export interface ReadOnlyBitSet {
  // Single bits
  get(index: number): number;

  // Set algebra (new sets)
  not(): BitSet;
  and(value: BitSetInput): BitSet;
  or(value: BitSetInput): BitSet;
  xor(value: BitSetInput): BitSet;
  andNot(value: BitSetInput): BitSet;

  // Queries without allocation
  equals(value: BitSetInput): boolean;
  intersects(value: BitSetInput): boolean;
  isSubsetOf(value: BitSetInput): boolean;
  isEmpty(): boolean;
  cardinality(): number;
  andCardinality(value: BitSetInput): number;
  orCardinality(value: BitSetInput): number;
  xorCardinality(value: BitSetInput): number;
  andNotCardinality(value: BitSetInput): number;

  // Search and navigation
  nextSetBit(fromIndex?: number): number;
  nextClearBit(fromIndex?: number): number;
  previousSetBit(fromIndex: number): number;
  previousClearBit(fromIndex: number): number;
  rank(index: number): number;
  select(k: number): number;
  msb(): number;
  lsb(): number;
  ntz(): number;

  // Iteration
  forEach(callback: (index: number) => void): void;
  indices(fromIndex?: number): IterableIterator<number>;
  [Symbol.iterator](): Iterator<number>;

  // Conversion
  clone(): BitSet;
  slice(fromIndex?: number, toIndex?: number): BitSet | null;
  toArray(): number[];
  toUint8Array(length?: number): Uint8Array;
  toString(base?: number): string;
}

export interface BitSet extends ReadOnlyBitSet {
  /** Little-endian 32-bit words; bit `i` lives in `data[i >>> 5]` at offset `i & 31`. */
  data: number[];
  /** Fill word for every bit beyond `data`: 0 (finite) or -1 (infinite run of ones). */
  _: number;

  // Single bits and ranges
  set(index?: number, value?: number): BitSet;
  setRange(fromIndex: number, toIndex: number, value?: number | string): BitSet;
  clear(fromIndex?: number, toIndex?: number): BitSet;
  flip(fromIndex?: number, toIndex?: number): BitSet;

  // Set algebra in place
  andWith(value: BitSetInput): BitSet;
  orWith(value: BitSetInput): BitSet;
  xorWith(value: BitSetInput): BitSet;
  andNotWith(value: BitSetInput): BitSet;
}

export interface BitSetConstructor {
  new(input?: BitSetInput): BitSet;
  (input?: BitSetInput): BitSet;
  prototype: BitSet;
  fromBinaryString(value: string): BitSet;
  fromHexString(value: string): BitSet;
  Random(length?: number): BitSet;
}

interface Storage {
  data: number[];
  _: number;
}

/* ------------------------------------------------------------------------------------------------
 * Word helpers
 * --------------------------------------------------------------------------------------------- */

/** Number of set bits in a 32-bit word (Hacker's Delight, 5-2). */
function popCount(v: number): number {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  v = (v + (v >>> 4)) & 0x0F0F0F0F;
  return (v * 0x01010101) >>> 24;
}

/** Population count of four words with a single final multiply (idea from FastBitSet). */
function popCount4(v1: number, v2: number, v3: number, v4: number): number {
  v1 -= (v1 >>> 1) & 0x55555555;
  v2 -= (v2 >>> 1) & 0x55555555;
  v3 -= (v3 >>> 1) & 0x55555555;
  v4 -= (v4 >>> 1) & 0x55555555;

  v1 = (v1 & 0x33333333) + ((v1 >>> 2) & 0x33333333);
  v2 = (v2 & 0x33333333) + ((v2 >>> 2) & 0x33333333);
  v3 = (v3 & 0x33333333) + ((v3 >>> 2) & 0x33333333);
  v4 = (v4 & 0x33333333) + ((v4 >>> 2) & 0x33333333);

  v1 = (v1 + (v1 >>> 4)) & 0x0F0F0F0F;
  v2 = (v2 + (v2 >>> 4)) & 0x0F0F0F0F;
  v3 = (v3 + (v3 >>> 4)) & 0x0F0F0F0F;
  v4 = (v4 + (v4 >>> 4)) & 0x0F0F0F0F;

  return ((v1 + v2 + v3 + v4) * 0x01010101) >>> 24;
}

/** Index of the lowest set bit of a non-zero word. */
function lowestBit(v: number): number {
  return 31 - Math.clz32(v & -v);
}

/** Index of the highest set bit of a non-zero word. */
function highestBit(v: number): number {
  return 31 - Math.clz32(v);
}

/** Mask of bits `offset..31`. */
function maskFrom(offset: number): number {
  return -1 << offset;
}

/** Mask of bits `0..offset` (inclusive; `maskThrough(31)` is all ones). */
function maskThrough(offset: number): number {
  return -1 >>> (WORD_MASK - offset);
}

/** Total number of set bits in `data` (bounded by `data.length`, so V8 drops the bounds checks). */
function countWords(data: number[]): number {
  const n = data.length;
  let sum = 0;
  let i = 0;

  for (; i + 3 < n; i += 4) {
    sum += popCount4(data[i], data[i + 1], data[i + 2], data[i + 3]);
  }
  for (; i < n; i++) {
    sum += popCount(data[i]);
  }

  return sum;
}

/** Number of set bits in the first `words` words of `data`. */
function countPrefix(data: number[], words: number): number {
  let sum = 0;

  for (let i = 0; i < words; i++) {
    sum += popCount(data[i]);
  }

  return sum;
}

/** Grows `set.data` with its fill word until it holds `words` words. */
function grow(set: Storage, words: number): void {
  const data = set.data;
  const fill = set._ | 0;

  for (let i = data.length; i < words; i++) {
    data[i] = fill;
  }
}

/* ------------------------------------------------------------------------------------------------
 * Parsing
 * --------------------------------------------------------------------------------------------- */

function isStorage(value: unknown): value is Storage {
  if (typeof value !== 'object' || value === null) return false;

  const storage = value as Storage;
  return Array.isArray(storage.data) && typeof storage._ === 'number';
}

function invalid(): never {
  throw SyntaxError('Invalid param');
}

/** Reads `value` into fresh storage. BitSets and storage-like objects are not copied. */
function operand(value?: BitSetInput): Storage {
  if (value instanceof BitSet || isStorage(value)) {
    return value as Storage;
  }

  if (value == null) {
    return { data: [0], _: 0 };
  }

  switch (typeof value) {
    case 'number':
      return { data: fromNumber(value), _: 0 };
    case 'string':
      return { data: fromString(value), _: 0 };
  }

  if (Array.isArray(value)) {
    return fromIndices(value);
  }

  if (typeof Uint8Array !== 'undefined' && value instanceof Uint8Array) {
    return { data: fromBytes(value), _: 0 };
  }

  return invalid();
}

/**
 * Integers `0 .. 2^53 - 1` keep all their bits; negative int32 values keep their 32-bit pattern
 * (`-1` is 32 ones), fractions are truncated.
 */
function fromNumber(value: number): number[] {
  if (!isFinite(value)) invalid();
  if (value < -0x80000000) throw RangeError('Number below -2^31');

  if (value <= 0xFFFFFFFF) {
    return [value | 0];
  }

  if (!Number.isSafeInteger(value)) throw RangeError('Number exceeds 2^53 - 1');

  const low = value | 0;
  const high = (value / 4294967296) | 0;
  return [low, high];
}

/** Binary (`'0101'`, `'0b0101'`) or hexadecimal (`'0xaffe'`) strings, most significant digit first. */
function fromString(value: string): number[] {
  const prefix = value.slice(0, 2).toLowerCase();
  const hex = prefix === '0x';
  const digits = hex || prefix === '0b' ? value.slice(2) : value;

  const valid = hex ? /^[0-9a-f]+$/i : /^[01]+$/;
  if (!valid.test(digits)) invalid();

  // Parse word-sized chunks from the least significant (rightmost) end.
  const chunk = hex ? 8 : WORD_BITS;
  const base = hex ? 16 : 2;
  const data: number[] = [];

  for (let end = digits.length; end > 0; end -= chunk) {
    const begin = Math.max(0, end - chunk);
    data.push(parseInt(digits.slice(begin, end), base) | 0);
  }

  return data;
}

/** Array of bit indices; `Infinity` marks every bit beyond the stored words as set. */
function fromIndices(indices: number[]): Storage {
  const data = [0];
  let fill = 0;

  for (let i = 0; i < indices.length; i++) {
    const index = indices[i];

    if (index === Infinity) {
      fill = -1;
      continue;
    }

    if (!(index >= 0 && index <= 0x7FFFFFFF)) invalid();

    const word = index >>> WORD_LOG;
    while (data.length <= word) {
      data.push(0);
    }
    data[word] |= 1 << index;
  }

  return { data, _: fill };
}

/** Bytes in little-endian order: byte `i` holds bits `8i .. 8i + 7`. */
function fromBytes(bytes: Uint8Array): number[] {
  const words = Math.max(1, (bytes.length + 3) >>> 2);
  const data: number[] = [];

  for (let i = 0; i < words; i++) {
    data.push(0);
  }

  for (let i = 0; i < bytes.length; i++) {
    const shift = (i & 3) << 3; // byte position inside its word: 0, 8, 16 or 24
    data[i >>> 2] |= bytes[i] << shift;
  }

  return data;
}

/* ------------------------------------------------------------------------------------------------
 * In-place kernels shared by the immutable and the mutating operations.
 *
 * Each kernel combines the overlapping words, then applies the other operand's fill word to the
 * rest of the target. The overlap loops are unrolled by eight: measured 8–10 % faster on V8 than a
 * plain loop (unrolling by four is not).
 * --------------------------------------------------------------------------------------------- */

function andInto(target: Storage, other: Storage): void {
  const p = other.data;
  const pFill = other._ | 0;

  // An infinite target needs every word the operand has.
  if (target._ !== 0) grow(target, p.length);

  const t = target.data;
  const n = Math.min(t.length, p.length);
  let i = 0;

  for (; i + 7 < n; i += 8) {
    t[i] &= p[i];
    t[i + 1] &= p[i + 1];
    t[i + 2] &= p[i + 2];
    t[i + 3] &= p[i + 3];
    t[i + 4] &= p[i + 4];
    t[i + 5] &= p[i + 5];
    t[i + 6] &= p[i + 6];
    t[i + 7] &= p[i + 7];
  }
  for (; i < n; i++) {
    t[i] &= p[i];
  }

  // Beyond the operand: x & 0 = 0, x & -1 = x.
  if (pFill === 0) {
    for (; i < t.length; i++) {
      t[i] = 0;
    }
  }

  target._ &= pFill;
}

function orInto(target: Storage, other: Storage): void {
  const p = other.data;
  const pFill = other._ | 0;

  if (target.data.length < p.length) grow(target, p.length);

  const t = target.data;
  const n = p.length;
  let i = 0;

  for (; i + 7 < n; i += 8) {
    t[i] |= p[i];
    t[i + 1] |= p[i + 1];
    t[i + 2] |= p[i + 2];
    t[i + 3] |= p[i + 3];
    t[i + 4] |= p[i + 4];
    t[i + 5] |= p[i + 5];
    t[i + 6] |= p[i + 6];
    t[i + 7] |= p[i + 7];
  }
  for (; i < n; i++) {
    t[i] |= p[i];
  }

  // Beyond the operand: x | 0 = x, x | -1 = -1.
  if (pFill !== 0) {
    for (; i < t.length; i++) {
      t[i] = -1;
    }
  }

  target._ |= pFill;
}

function xorInto(target: Storage, other: Storage): void {
  const p = other.data;
  const pFill = other._ | 0;

  if (target.data.length < p.length) grow(target, p.length);

  const t = target.data;
  const n = p.length;
  let i = 0;

  for (; i + 7 < n; i += 8) {
    t[i] ^= p[i];
    t[i + 1] ^= p[i + 1];
    t[i + 2] ^= p[i + 2];
    t[i + 3] ^= p[i + 3];
    t[i + 4] ^= p[i + 4];
    t[i + 5] ^= p[i + 5];
    t[i + 6] ^= p[i + 6];
    t[i + 7] ^= p[i + 7];
  }
  for (; i < n; i++) {
    t[i] ^= p[i];
  }

  // Beyond the operand: x ^ 0 = x, x ^ -1 = ~x.
  if (pFill !== 0) {
    for (; i < t.length; i++) {
      t[i] = ~t[i];
    }
  }

  target._ ^= pFill;
}

function andNotInto(target: Storage, other: Storage): void {
  const p = other.data;
  const pFill = other._ | 0;

  // An infinite target needs every word the operand has.
  if (target._ !== 0) grow(target, p.length);

  const t = target.data;
  const n = Math.min(t.length, p.length);
  let i = 0;

  for (; i + 7 < n; i += 8) {
    t[i] &= ~p[i];
    t[i + 1] &= ~p[i + 1];
    t[i + 2] &= ~p[i + 2];
    t[i + 3] &= ~p[i + 3];
    t[i + 4] &= ~p[i + 4];
    t[i + 5] &= ~p[i + 5];
    t[i + 6] &= ~p[i + 6];
    t[i + 7] &= ~p[i + 7];
  }
  for (; i < n; i++) {
    t[i] &= ~p[i];
  }

  // Beyond the operand: x & ~0 = x, x & ~-1 = 0.
  if (pFill !== 0) {
    for (; i < t.length; i++) {
      t[i] = 0;
    }
  }

  target._ &= ~pFill;
}

const CLEAR = 0;
const SET = 1;
const FLIP = 2;

/** Clears, sets or flips the inclusive range `from..to` (both already validated). */
function updateRange(set: Storage, from: number, to: number, op: number): void {
  const first = from >>> WORD_LOG;
  const last = to >>> WORD_LOG;
  grow(set, last + 1);

  const data = set.data;
  const head = maskFrom(from & WORD_MASK); // bits of the first word that lie in the range
  const tail = maskThrough(to & WORD_MASK); // bits of the last word that lie in the range

  // Range inside a single word.
  if (first === last) {
    const mask = head & tail;

    if (op === SET) {
      data[first] |= mask;
    } else if (op === CLEAR) {
      data[first] &= ~mask;
    } else {
      data[first] ^= mask;
    }
    return;
  }

  // Partial first word, full words in between, partial last word.
  if (op === SET) {
    data[first] |= head;
    for (let w = first + 1; w < last; w++) {
      data[w] = -1;
    }
    data[last] |= tail;
  } else if (op === CLEAR) {
    data[first] &= ~head;
    for (let w = first + 1; w < last; w++) {
      data[w] = 0;
    }
    data[last] &= ~tail;
  } else {
    data[first] ^= head;
    for (let w = first + 1; w < last; w++) {
      data[w] = ~data[w];
    }
    data[last] ^= tail;
  }
}

const AND = 0;
const OR = 1;
const XOR = 2;
const AND_NOT = 3;

function combine(op: number, a: number, b: number): number {
  switch (op) {
    case AND:
      return a & b;
    case OR:
      return a | b;
    case XOR:
      return a ^ b;
    default:
      return a & ~b;
  }
}

/** Population count of `a <op> b` without materializing the result. */
function combinedCardinality(a: Storage, b: Storage, op: number): number {
  const aFill = a._ | 0;
  const bFill = b._ | 0;

  // Both fills combine to ones: the result is infinite.
  if (combine(op, aFill, bFill) !== 0) return Infinity;

  const ad = a.data;
  const bd = b.data;
  const n = Math.min(ad.length, bd.length);
  let sum = 0;
  let i = 0;

  // Overlap: one tight loop per operation, four words per popcount.
  switch (op) {
    case AND:
      for (; i + 3 < n; i += 4) {
        sum += popCount4(
          ad[i] & bd[i],
          ad[i + 1] & bd[i + 1],
          ad[i + 2] & bd[i + 2],
          ad[i + 3] & bd[i + 3]
        );
      }
      for (; i < n; i++) {
        sum += popCount(ad[i] & bd[i]);
      }
      break;

    case OR:
      for (; i + 3 < n; i += 4) {
        sum += popCount4(
          ad[i] | bd[i],
          ad[i + 1] | bd[i + 1],
          ad[i + 2] | bd[i + 2],
          ad[i + 3] | bd[i + 3]
        );
      }
      for (; i < n; i++) {
        sum += popCount(ad[i] | bd[i]);
      }
      break;

    case XOR:
      for (; i + 3 < n; i += 4) {
        sum += popCount4(
          ad[i] ^ bd[i],
          ad[i + 1] ^ bd[i + 1],
          ad[i + 2] ^ bd[i + 2],
          ad[i + 3] ^ bd[i + 3]
        );
      }
      for (; i < n; i++) {
        sum += popCount(ad[i] ^ bd[i]);
      }
      break;

    default:
      for (; i + 3 < n; i += 4) {
        sum += popCount4(
          ad[i] & ~bd[i],
          ad[i + 1] & ~bd[i + 1],
          ad[i + 2] & ~bd[i + 2],
          ad[i + 3] & ~bd[i + 3]
        );
      }
      for (; i < n; i++) {
        sum += popCount(ad[i] & ~bd[i]);
      }
  }

  // Tail: the longer side against the other side's fill word.
  for (; i < ad.length; i++) {
    sum += popCount(combine(op, ad[i], bFill));
  }
  for (; i < bd.length; i++) {
    sum += popCount(combine(op, aFill, bd[i]));
  }

  return sum;
}

/** True when `a <op> b` has at least one set bit; stops at the first one. */
function anyBits(a: Storage, b: Storage, op: number): boolean {
  const aFill = a._ | 0;
  const bFill = b._ | 0;

  // Both fills combine to ones: there are infinitely many set bits.
  if (combine(op, aFill, bFill) !== 0) return true;

  const ad = a.data;
  const bd = b.data;
  const n = Math.min(ad.length, bd.length);
  let i = 0;

  // Overlap: one tight loop per operation (a generic combine() here costs ~30 %).
  switch (op) {
    case AND:
      for (; i < n; i++) {
        if ((ad[i] & bd[i]) !== 0) return true;
      }
      break;

    case XOR:
      for (; i < n; i++) {
        if (ad[i] !== bd[i]) return true;
      }
      break;

    default:
      for (; i < n; i++) {
        if ((ad[i] & ~bd[i]) !== 0) return true;
      }
  }

  // Tail: the longer side against the other side's fill word.
  for (; i < ad.length; i++) {
    if (combine(op, ad[i], bFill) !== 0) return true;
  }
  for (; i < bd.length; i++) {
    if (combine(op, aFill, bd[i]) !== 0) return true;
  }

  return false;
}

/* ------------------------------------------------------------------------------------------------
 * Navigation. `invert` selects what is searched for: 0 finds set bits, -1 finds clear bits
 * (XOR with -1 turns every clear bit into a set bit).
 * --------------------------------------------------------------------------------------------- */

/** Lowest matching index `>= from` (from >= 0), or -1. */
function scanUp(set: Storage, from: number, invert: number): number {
  const data = set.data;
  const fillMatches = (set._ ^ invert) !== 0;
  let word = from >>> WORD_LOG;

  // Start beyond the stored words: only the fill decides.
  if (word >= data.length) {
    return fillMatches ? from : -1;
  }

  // First word without the bits below `from`, then word by word upwards.
  let w = (data[word] ^ invert) & maskFrom(from & WORD_MASK);

  while (w === 0) {
    word++;
    if (word === data.length) {
      return fillMatches ? word * WORD_BITS : -1;
    }
    w = data[word] ^ invert;
  }

  return word * WORD_BITS + lowestBit(w);
}

/** Highest matching index `<= from` (from >= 0), or -1. */
function scanDown(set: Storage, from: number, invert: number): number {
  const data = set.data;
  let word = from >>> WORD_LOG;
  let w: number;

  if (word < data.length) {
    // First word without the bits above `from`.
    w = (data[word] ^ invert) & maskThrough(from & WORD_MASK);
  } else {
    // Start beyond the stored words: a matching fill means `from` itself matches.
    if ((set._ ^ invert) !== 0) return from;

    word = data.length - 1;
    w = data[word] ^ invert;
  }

  while (w === 0) {
    word--;
    if (word < 0) return -1;
    w = data[word] ^ invert;
  }

  return word * WORD_BITS + highestBit(w);
}

/* ------------------------------------------------------------------------------------------------
 * String conversion
 * --------------------------------------------------------------------------------------------- */

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * Power-of-two bases (2, 4, 8, 16, 32). Infinite sets print their two's-complement digits after
 * a `...` prefix and four copies of the highest digit, e.g. `...1111011` or `...ffff5`.
 */
function toPowerOfTwoString(set: Storage, base: number): string {
  const data = set.data;
  const fill = set._ | 0;
  const bits = WORD_MASK - Math.clz32(base); // bits per digit
  let ret = '';

  if (WORD_BITS % bits === 0) {
    // Bases 2, 4, 16: every word is a fixed number of digits.
    const width = WORD_BITS / bits;

    for (let i = data.length - 1; i >= 0; i--) {
      ret += (data[i] >>> 0).toString(base).padStart(width, '0');
    }
  } else {
    // Bases 8, 32: digits straddle word boundaries; include one digit of fill on top.
    const total = Math.ceil((data.length * WORD_BITS + 1) / bits) * bits;
    const digits: string[] = [];

    for (let pos = 0; pos < total; pos += bits) {
      const word = pos >>> WORD_LOG;
      const offset = pos & WORD_MASK;
      const lo = word < data.length ? data[word] : fill;
      const hi = word + 1 < data.length ? data[word + 1] : fill;

      const straddles = offset + bits > WORD_BITS;
      const value = straddles ? (lo >>> offset) | (hi << (WORD_BITS - offset)) : lo >>> offset;

      digits.push(DIGITS[value & (base - 1)]);
    }

    ret = digits.reverse().join('');
  }

  // Finite: drop leading zeros, but keep a single "0".
  if (fill === 0) {
    return ret.replace(/^0+(?=.)/, '');
  }

  // Infinite: replace the leading run of highest digits by the "...dddd" prefix.
  const top = DIGITS[base - 1];
  let start = 0;
  while (start < ret.length && ret[start] === top) {
    start++;
  }

  return '...' + top.repeat(4) + ret.slice(start);
}

/**
 * Any other base. Repeatedly divides 16-bit limbs by the largest power of the base below 2^31, so a
 * division pass produces several digits at once. Infinite sets have no finite digit string; they
 * print as the negative two's-complement integer they represent (like `BigInt`), e.g. `-6`.
 */
function toGenericString(set: Storage, base: number): string {
  let data = set.data;
  let sign = '';

  // Infinite set: print the magnitude |value| = ~data + 1 with a minus sign.
  if (set._ !== 0) {
    data = data.map(w => ~w);

    let i = 0;
    while (i < data.length && data[i] === -1) {
      data[i] = 0;
      i++;
    }

    if (i < data.length) {
      data[i]++;
    } else {
      data.push(1);
    }

    sign = '-';
  }

  // Limbs of 16 bits, most significant first, without leading zeros.
  const limbs: number[] = [];
  for (let i = data.length - 1; i >= 0; i--) {
    limbs.push(data[i] >>> 16, data[i] & 0xFFFF);
  }

  let start = 0;
  while (start < limbs.length && limbs[start] === 0) {
    start++;
  }
  if (start === limbs.length) return '0';

  // Largest power of the base below 2^31: one division yields `chunkDigits` digits.
  let chunkDigits = 1;
  let divisor = base;
  while (divisor * base < 0x80000000) {
    divisor *= base;
    chunkDigits++;
  }

  const chunks: string[] = [];

  while (start < limbs.length) {
    let remainder = 0;

    for (let i = start; i < limbs.length; i++) {
      const current = remainder * 65536 + limbs[i]; // < 2^47, exact in a double
      const quotient = Math.floor(current / divisor);
      remainder = current - quotient * divisor;
      limbs[i] = quotient;
    }

    while (start < limbs.length && limbs[start] === 0) {
      start++;
    }

    // Inner chunks keep their leading zeros; the most significant one does not.
    const chunk = remainder.toString(base);
    chunks.push(start < limbs.length ? chunk.padStart(chunkDigits, '0') : chunk);
  }

  return sign + chunks.reverse().join('');
}

/* ------------------------------------------------------------------------------------------------
 * BitSet
 * --------------------------------------------------------------------------------------------- */

function create(data: number[], fill: number): BitSet {
  const set: BitSet = Object.create(BitSet.prototype);
  set.data = data;
  set._ = fill;
  return set;
}

/** Clamps an optional start index to a non-negative int32. */
function startIndex(index?: number): number {
  return Math.max(0, (index ?? 0) | 0);
}

/**
 * Creates a bit set from a bit-index array, a binary/hex string, a number, a Uint8Array or another
 * bit set (copied). Callable with or without `new`.
 */
export const BitSet = function (this: BitSet | undefined, param?: BitSetInput): BitSet {
  if (!(this instanceof BitSet)) {
    return new BitSet(param);
  }

  const source = param == null
    ? { data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], _: 0 }
    : operand(param);

  // Parsed input is already private storage; an existing set is copied, never shared.
  this.data = source === param ? source.data.slice() : source.data;
  this._ = source._ | 0;

  return this;
} as BitSetConstructor;

BitSet.prototype = {
  data: [],
  _: 0,

  /* ----- Single bits and ranges (mutating) ----- */

  /** Sets bit `index` to `value` (default 1). Negative indices are ignored. */
  set(index?: number, value?: number): BitSet {
    index = (index ?? 0) | 0;
    if (index < 0) return this;

    const word = index >>> WORD_LOG;
    if (word >= this.data.length) grow(this, word + 1);

    if (value === undefined || value) {
      this.data[word] |= 1 << index;
    } else {
      this.data[word] &= ~(1 << index);
    }

    return this;
  },

  /** Bit `index` as 0 or 1. Bits beyond the stored words are the fill bit; negative indices are 0. */
  get(index: number): number {
    // undefined beyond the stored words, and for index < 0 (huge word number)
    const word = this.data[index >>> WORD_LOG];

    if (word !== undefined) {
      return (word >>> index) & 1;
    }

    return index < 0 ? 0 : this._ & 1;
  },

  /** Sets the inclusive range `from..to` to `value` (default 1; `0`, `'0'` and `''` clear it). */
  setRange(from: number, to: number, value?: number | string): BitSet {
    from |= 0;
    to |= 0;
    if (from < 0 || to < from) return this;

    const one = value === undefined
      || (typeof value === 'string' ? value !== '' && Number(value) !== 0 : !!value);

    updateRange(this, from, to, one ? SET : CLEAR);
    return this;
  },

  /** Clears everything (no arguments), one bit, or the inclusive range `from..to`. */
  clear(from?: number, to?: number): BitSet {
    if (from === undefined) {
      this.data.fill(0);
      this._ = 0;
      return this;
    }

    from |= 0;
    to = to === undefined ? from : to | 0;

    if (from >= 0 && from <= to) {
      updateRange(this, from, to, CLEAR);
    }
    return this;
  },

  /** Toggles everything (no arguments), one bit, or the inclusive range `from..to`. */
  flip(from?: number, to?: number): BitSet {
    if (from === undefined) {
      const data = this.data;
      for (let i = 0; i < data.length; i++) {
        data[i] = ~data[i];
      }
      this._ = ~this._;
      return this;
    }

    from |= 0;
    to = to === undefined ? from : to | 0;

    if (from >= 0 && from <= to) {
      updateRange(this, from, to, FLIP);
    }
    return this;
  },

  /* ----- Set algebra: immutable ----- */

  /** Bitwise complement as a new set. */
  not(): BitSet {
    const out = this.data.slice();

    for (let i = 0; i < out.length; i++) {
      out[i] = ~out[i];
    }

    return create(out, ~this._);
  },

  /** Intersection as a new set. */
  and(value: BitSetInput): BitSet {
    const result = this.clone();
    andInto(result, operand(value));
    return result;
  },

  /** Union as a new set. */
  or(value: BitSetInput): BitSet {
    const result = this.clone();
    orInto(result, operand(value));
    return result;
  },

  /** Symmetric difference as a new set. */
  xor(value: BitSetInput): BitSet {
    const result = this.clone();
    xorInto(result, operand(value));
    return result;
  },

  /** Difference `this ∧ ¬value` as a new set. */
  andNot(value: BitSetInput): BitSet {
    const result = this.clone();
    andNotInto(result, operand(value));
    return result;
  },

  /* ----- Set algebra: in place ----- */

  /** In-place intersection; returns `this`. */
  andWith(value: BitSetInput): BitSet {
    andInto(this, operand(value));
    return this;
  },

  /** In-place union; returns `this`. */
  orWith(value: BitSetInput): BitSet {
    orInto(this, operand(value));
    return this;
  },

  /** In-place symmetric difference; returns `this`. */
  xorWith(value: BitSetInput): BitSet {
    xorInto(this, operand(value));
    return this;
  },

  /** In-place difference; returns `this`. */
  andNotWith(value: BitSetInput): BitSet {
    andNotInto(this, operand(value));
    return this;
  },

  /* ----- Queries without allocation ----- */

  /** True when both sets contain exactly the same bits (valid for infinite sets too). */
  equals(value: BitSetInput): boolean {
    return !anyBits(this, operand(value), XOR);
  },

  /** True when both sets share at least one bit. */
  intersects(value: BitSetInput): boolean {
    return anyBits(this, operand(value), AND);
  },

  /** True when every bit of this set is also set in `value`. */
  isSubsetOf(value: BitSetInput): boolean {
    return !anyBits(this, operand(value), AND_NOT);
  },

  /** True when no bit is set (and the set is finite). */
  isEmpty(): boolean {
    if (this._ !== 0) return false;

    const data = this.data;
    for (let i = 0; i < data.length; i++) {
      if (data[i] !== 0) return false;
    }

    return true;
  },

  /** Number of set bits; `Infinity` for infinite sets. */
  cardinality(): number {
    return this._ !== 0 ? Infinity : countWords(this.data);
  },

  /** Number of bits set in `this ∧ value`. */
  andCardinality(value: BitSetInput): number {
    return combinedCardinality(this, operand(value), AND);
  },

  /** Number of bits set in `this ∨ value`. */
  orCardinality(value: BitSetInput): number {
    return combinedCardinality(this, operand(value), OR);
  },

  /** Number of bits set in `this ⊕ value`. */
  xorCardinality(value: BitSetInput): number {
    return combinedCardinality(this, operand(value), XOR);
  },

  /** Number of bits set in `this ∧ ¬value`. */
  andNotCardinality(value: BitSetInput): number {
    return combinedCardinality(this, operand(value), AND_NOT);
  },

  /* ----- Search and navigation ----- */

  /** Lowest set index `>= from` (default 0), or -1 if there is none. */
  nextSetBit(from?: number): number {
    return scanUp(this, startIndex(from), 0);
  },

  /** Lowest clear index `>= from` (default 0), or -1 if there is none. */
  nextClearBit(from?: number): number {
    return scanUp(this, startIndex(from), -1);
  },

  /** Highest set index `<= from`, or -1 if there is none. */
  previousSetBit(from: number): number {
    from |= 0;
    return from < 0 ? -1 : scanDown(this, from, 0);
  },

  /** Highest clear index `<= from`, or -1 if there is none. */
  previousClearBit(from: number): number {
    from |= 0;
    return from < 0 ? -1 : scanDown(this, from, -1);
  },

  /** Number of set bits below `index`, i.e. in `0 .. index - 1`. */
  rank(index: number): number {
    index |= 0;
    if (index <= 0) return 0;

    const data = this.data;
    const word = index >>> WORD_LOG;

    // Beyond the stored words, every further bit counts as the fill bit.
    if (word >= data.length) {
      const beyond = this._ !== 0 ? index - data.length * WORD_BITS : 0;
      return countWords(data) + beyond;
    }

    const below = data[word] & ~maskFrom(index & WORD_MASK);
    return countPrefix(data, word) + popCount(below);
  },

  /** Index of the set bit with rank `k` (the `k`-th set bit, counting from 0), or -1 if there is none. */
  select(k: number): number {
    k |= 0;
    if (k < 0) return -1;

    const data = this.data;

    for (let i = 0; i < data.length; i++) {
      const count = popCount(data[i]);

      if (k < count) {
        // The wanted bit is in this word: drop its k lowest set bits.
        let w = data[i];
        for (; k > 0; k--) {
          w &= w - 1;
        }
        return i * WORD_BITS + lowestBit(w);
      }

      k -= count;
    }

    return this._ !== 0 ? data.length * WORD_BITS + k : -1;
  },

  /** Index of the highest set bit; `Infinity` for empty and for infinite sets. */
  msb(): number {
    if (this._ !== 0) return Infinity;

    const index = scanDown(this, this.data.length * WORD_BITS - 1, 0);
    return index < 0 ? Infinity : index;
  },

  /** Number of trailing zeros, i.e. the index of the lowest set bit; `Infinity` for the empty set. */
  ntz(): number {
    const index = scanUp(this, 0, 0);
    return index < 0 ? Infinity : index;
  },

  /** Index of the lowest set bit; 0 for the empty set (use `ntz()` or `nextSetBit()` to tell them apart). */
  lsb(): number {
    const index = scanUp(this, 0, 0);
    return index < 0 ? 0 : index;
  },

  /* ----- Iteration ----- */

  /** Calls `callback` with every set index in ascending order. Throws a RangeError for infinite sets. */
  forEach(callback: (index: number) => void): void {
    if (this._ !== 0) throw RangeError('Cannot enumerate an infinite BitSet');

    const data = this.data;

    for (let i = 0; i < data.length; i++) {
      const base = i * WORD_BITS;

      // `w &= w - 1` clears the lowest set bit.
      for (let w = data[i]; w !== 0; w &= w - 1) {
        callback(base + lowestBit(w));
      }
    }
  },

  /** Lazily yields every set index `>= from` (default 0) in ascending order; endless for infinite sets. */
  *indices(from?: number): IterableIterator<number> {
    let index = scanUp(this, startIndex(from), 0);

    while (index >= 0) {
      yield index;
      index = scanUp(this, index + 1, 0);
    }
  },

  /**
   * Iterates the bit values (0 or 1) from bit 0 up to the most significant set bit; endless for
   * infinite sets. Use `indices()` or `forEach()` to visit only the set positions.
   */
  [Symbol.iterator](): Iterator<number> {
    const set = this;
    const msb = set.msb(); // Infinity for empty and for infinite sets
    const end = set._ !== 0 ? Infinity : msb === Infinity ? 0 : msb + 1;
    let index = 0;

    return {
      next(): IteratorResult<number> {
        if (index < end) {
          return { done: false, value: set.get(index++) };
        }
        return { done: true, value: undefined };
      }
    };
  },

  /* ----- Conversion ----- */

  /** Copy with its own storage. */
  clone(): BitSet {
    return create(this.data.slice(), this._);
  },

  /**
   * Extracts bits as a new set, shifted down to index 0.
   * - `slice()` clones.
   * - `slice(from)` keeps everything from `from` on, including an infinite run of ones.
   * - `slice(from, to)` returns the finite inclusive window `from..to`.
   * Returns `null` for a negative `from` or `to < from`.
   */
  slice(from?: number, to?: number): BitSet | null {
    if (from === undefined) return this.clone();

    from |= 0;
    if (from < 0) return null;

    const data = this.data;
    const fill = this._ | 0;
    const first = from >>> WORD_LOG;
    const offset = from & WORD_MASK;

    let words: number;
    if (to === undefined) {
      words = Math.max(1, data.length - first);
    } else {
      to |= 0;
      if (to < from) return null;
      words = ((to - from) >>> WORD_LOG) + 1;
    }

    // Each output word joins the upper part of one source word with the lower part of the next.
    const out: number[] = [];

    for (let src = first; src < first + words; src++) {
      const lo = src < data.length ? data[src] : fill;
      const hi = src + 1 < data.length ? data[src + 1] : fill;

      out.push(offset === 0 ? lo : (lo >>> offset) | (hi << (WORD_BITS - offset)));
    }

    if (to === undefined) {
      return create(out, fill);
    }

    // Finite window: cut the last word after bit `to`.
    out[words - 1] &= maskThrough((to - from) & WORD_MASK);
    return create(out, 0);
  },

  /** Indices of all set bits in ascending order; an infinite set ends with the sentinel `Infinity`. */
  toArray(): number[] {
    const data = this.data;
    const infinite = this._ !== 0;

    // Pre-sized: about twice as fast as push().
    const out = new Array<number>(countWords(data) + (infinite ? 1 : 0));
    let pos = 0;

    for (let i = 0; i < data.length; i++) {
      const base = i * WORD_BITS;

      for (let w = data[i]; w !== 0; w &= w - 1) {
        out[pos++] = base + lowestBit(w);
      }
    }

    if (infinite) {
      out[pos] = Infinity;
    }

    return out;
  },

  /**
   * Little-endian bytes (byte `i` holds bits `8i .. 8i + 7`), the inverse of `new BitSet(bytes)`.
   * Without `length`: up to the most significant set bit (RangeError for infinite sets). With `length`:
   * exactly that many bytes, truncated or filled with the set's fill bits.
   */
  toUint8Array(length?: number): Uint8Array {
    let size: number;

    if (length !== undefined) {
      size = Math.max(0, length | 0);
    } else {
      if (this._ !== 0) throw RangeError('Cannot serialize an infinite BitSet without a length');

      const msb = this.msb();
      size = msb === Infinity ? 0 : (msb >>> 3) + 1;
    }

    const bytes = new Uint8Array(size);
    const data = this.data;

    for (let i = 0; i < size; i++) {
      const word = i >>> 2;
      const shift = (i & 3) << 3; // byte position inside its word: 0, 8, 16 or 24

      bytes[i] = (word < data.length ? data[word] : this._) >>> shift;
    }

    return bytes;
  },

  /**
   * String in `base` 2..36 (default 2). Power-of-two bases show infinite sets as `...1111` + digits;
   * other bases show them as the negative two's-complement value.
   */
  toString(base?: number): string {
    base = (base ?? 0) | 0 || 2;
    if (base < 2 || base > 36) throw SyntaxError('Invalid base');

    const powerOfTwo = (base & (base - 1)) === 0;
    return powerOfTwo ? toPowerOfTwoString(this, base) : toGenericString(this, base);
  }
};

BitSet.fromBinaryString = function (value: string): BitSet {
  return new BitSet('0b' + value);
};

BitSet.fromHexString = function (value: string): BitSet {
  return new BitSet('0x' + value);
};

/**
 * Random finite set of `length` bits (default 32). Uses `crypto.getRandomValues` when available.
 */
BitSet.Random = function (length?: number): BitSet {
  const n = length === undefined || length < 0 ? WORD_BITS : length | 0;
  const words = Math.ceil(n / WORD_BITS);
  if (words === 0) return create([0], 0);

  const data: number[] = [];
  const crypto = (globalThis as { crypto?: { getRandomValues(array: Int32Array): Int32Array } }).crypto;

  if (crypto) {
    const random = crypto.getRandomValues(new Int32Array(words));
    for (let i = 0; i < words; i++) {
      data.push(random[i]);
    }
  } else {
    for (let i = 0; i < words; i++) {
      data.push((Math.random() * 4294967296) | 0);
    }
  }

  // Clear the bits above `n` in the last word.
  const rem = n & WORD_MASK;
  if (rem !== 0) {
    data[words - 1] &= maskThrough(rem - 1);
  }

  return create(data, 0);
};

export default BitSet;
