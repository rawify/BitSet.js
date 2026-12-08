"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/bitset.ts
var bitset_exports = {};
__export(bitset_exports, {
  BitSet: () => BitSet,
  default: () => bitset_default
});
module.exports = __toCommonJS(bitset_exports);
/**
 * @license BitSet v5.4.0 12/8/2026
 * https://raw.org/software/libraries/bitset-js/
 *
 * Copyright (c) 2026, Robert Eisele (https://raw.org/)
 * Licensed under the MIT license.
 **/
var WORD_BITS = 32;
var WORD_LOG = 5;
var WORD_MASK = 31;
function popCount(v) {
  v -= v >>> 1 & 1431655765;
  v = (v & 858993459) + (v >>> 2 & 858993459);
  v = v + (v >>> 4) & 252645135;
  return v * 16843009 >>> 24;
}
function popCount4(v1, v2, v3, v4) {
  v1 -= v1 >>> 1 & 1431655765;
  v2 -= v2 >>> 1 & 1431655765;
  v3 -= v3 >>> 1 & 1431655765;
  v4 -= v4 >>> 1 & 1431655765;
  v1 = (v1 & 858993459) + (v1 >>> 2 & 858993459);
  v2 = (v2 & 858993459) + (v2 >>> 2 & 858993459);
  v3 = (v3 & 858993459) + (v3 >>> 2 & 858993459);
  v4 = (v4 & 858993459) + (v4 >>> 2 & 858993459);
  v1 = v1 + (v1 >>> 4) & 252645135;
  v2 = v2 + (v2 >>> 4) & 252645135;
  v3 = v3 + (v3 >>> 4) & 252645135;
  v4 = v4 + (v4 >>> 4) & 252645135;
  return (v1 + v2 + v3 + v4) * 16843009 >>> 24;
}
function lowestBit(v) {
  return 31 - Math.clz32(v & -v);
}
function highestBit(v) {
  return 31 - Math.clz32(v);
}
function maskFrom(offset) {
  return -1 << offset;
}
function maskThrough(offset) {
  return -1 >>> WORD_MASK - offset;
}
function countWords(data) {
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
function countPrefix(data, words) {
  let sum = 0;
  for (let i = 0; i < words; i++) {
    sum += popCount(data[i]);
  }
  return sum;
}
function grow(set, words) {
  const data = set.data;
  const fill = set._ | 0;
  for (let i = data.length; i < words; i++) {
    data[i] = fill;
  }
}
function isStorage(value) {
  if (typeof value !== "object" || value === null) return false;
  const storage = value;
  return Array.isArray(storage.data) && typeof storage._ === "number";
}
function invalid() {
  throw SyntaxError("Invalid param");
}
function operand(value) {
  if (value instanceof BitSet || isStorage(value)) {
    return value;
  }
  if (value == null) {
    return { data: [0], _: 0 };
  }
  switch (typeof value) {
    case "number":
      return { data: fromNumber(value), _: 0 };
    case "string":
      return { data: fromString(value), _: 0 };
  }
  if (Array.isArray(value)) {
    return fromIndices(value);
  }
  if (typeof Uint8Array !== "undefined" && value instanceof Uint8Array) {
    return { data: fromBytes(value), _: 0 };
  }
  return invalid();
}
function fromNumber(value) {
  if (!isFinite(value)) invalid();
  if (value < -2147483648) throw RangeError("Number below -2^31");
  if (value <= 4294967295) {
    return [value | 0];
  }
  if (!Number.isSafeInteger(value)) throw RangeError("Number exceeds 2^53 - 1");
  const low = value | 0;
  const high = value / 4294967296 | 0;
  return [low, high];
}
function fromString(value) {
  const prefix = value.slice(0, 2).toLowerCase();
  const hex = prefix === "0x";
  const digits = hex || prefix === "0b" ? value.slice(2) : value;
  const valid = hex ? /^[0-9a-f]+$/i : /^[01]+$/;
  if (!valid.test(digits)) invalid();
  const chunk = hex ? 8 : WORD_BITS;
  const base = hex ? 16 : 2;
  const data = [];
  for (let end = digits.length; end > 0; end -= chunk) {
    const begin = Math.max(0, end - chunk);
    data.push(parseInt(digits.slice(begin, end), base) | 0);
  }
  return data;
}
function fromIndices(indices) {
  const data = [0];
  let fill = 0;
  for (let i = 0; i < indices.length; i++) {
    const index = indices[i];
    if (index === Infinity) {
      fill = -1;
      continue;
    }
    if (!(index >= 0 && index <= 2147483647)) invalid();
    const word = index >>> WORD_LOG;
    while (data.length <= word) {
      data.push(0);
    }
    data[word] |= 1 << index;
  }
  return { data, _: fill };
}
function fromBytes(bytes) {
  const words = Math.max(1, bytes.length + 3 >>> 2);
  const data = [];
  for (let i = 0; i < words; i++) {
    data.push(0);
  }
  for (let i = 0; i < bytes.length; i++) {
    const shift = (i & 3) << 3;
    data[i >>> 2] |= bytes[i] << shift;
  }
  return data;
}
function andInto(target, other) {
  const p = other.data;
  const pFill = other._ | 0;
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
  if (pFill === 0) {
    for (; i < t.length; i++) {
      t[i] = 0;
    }
  }
  target._ &= pFill;
}
function orInto(target, other) {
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
  if (pFill !== 0) {
    for (; i < t.length; i++) {
      t[i] = -1;
    }
  }
  target._ |= pFill;
}
function xorInto(target, other) {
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
  if (pFill !== 0) {
    for (; i < t.length; i++) {
      t[i] = ~t[i];
    }
  }
  target._ ^= pFill;
}
function andNotInto(target, other) {
  const p = other.data;
  const pFill = other._ | 0;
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
  if (pFill !== 0) {
    for (; i < t.length; i++) {
      t[i] = 0;
    }
  }
  target._ &= ~pFill;
}
var CLEAR = 0;
var SET = 1;
var FLIP = 2;
function updateRange(set, from, to, op) {
  const first = from >>> WORD_LOG;
  const last = to >>> WORD_LOG;
  grow(set, last + 1);
  const data = set.data;
  const head = maskFrom(from & WORD_MASK);
  const tail = maskThrough(to & WORD_MASK);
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
var AND = 0;
var OR = 1;
var XOR = 2;
var AND_NOT = 3;
function combine(op, a, b) {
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
function combinedCardinality(a, b, op) {
  const aFill = a._ | 0;
  const bFill = b._ | 0;
  if (combine(op, aFill, bFill) !== 0) return Infinity;
  const ad = a.data;
  const bd = b.data;
  const n = Math.min(ad.length, bd.length);
  let sum = 0;
  let i = 0;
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
  for (; i < ad.length; i++) {
    sum += popCount(combine(op, ad[i], bFill));
  }
  for (; i < bd.length; i++) {
    sum += popCount(combine(op, aFill, bd[i]));
  }
  return sum;
}
function anyBits(a, b, op) {
  const aFill = a._ | 0;
  const bFill = b._ | 0;
  if (combine(op, aFill, bFill) !== 0) return true;
  const ad = a.data;
  const bd = b.data;
  const n = Math.min(ad.length, bd.length);
  let i = 0;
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
  for (; i < ad.length; i++) {
    if (combine(op, ad[i], bFill) !== 0) return true;
  }
  for (; i < bd.length; i++) {
    if (combine(op, aFill, bd[i]) !== 0) return true;
  }
  return false;
}
function scanUp(set, from, invert) {
  const data = set.data;
  const fillMatches = (set._ ^ invert) !== 0;
  let word = from >>> WORD_LOG;
  if (word >= data.length) {
    return fillMatches ? from : -1;
  }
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
function scanDown(set, from, invert) {
  const data = set.data;
  let word = from >>> WORD_LOG;
  let w;
  if (word < data.length) {
    w = (data[word] ^ invert) & maskThrough(from & WORD_MASK);
  } else {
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
var DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
function toPowerOfTwoString(set, base) {
  const data = set.data;
  const fill = set._ | 0;
  const bits = WORD_MASK - Math.clz32(base);
  let ret = "";
  if (WORD_BITS % bits === 0) {
    const width = WORD_BITS / bits;
    for (let i = data.length - 1; i >= 0; i--) {
      ret += (data[i] >>> 0).toString(base).padStart(width, "0");
    }
  } else {
    const total = Math.ceil((data.length * WORD_BITS + 1) / bits) * bits;
    const digits = [];
    for (let pos = 0; pos < total; pos += bits) {
      const word = pos >>> WORD_LOG;
      const offset = pos & WORD_MASK;
      const lo = word < data.length ? data[word] : fill;
      const hi = word + 1 < data.length ? data[word + 1] : fill;
      const straddles = offset + bits > WORD_BITS;
      const value = straddles ? lo >>> offset | hi << WORD_BITS - offset : lo >>> offset;
      digits.push(DIGITS[value & base - 1]);
    }
    ret = digits.reverse().join("");
  }
  if (fill === 0) {
    return ret.replace(/^0+(?=.)/, "");
  }
  const top = DIGITS[base - 1];
  let start = 0;
  while (start < ret.length && ret[start] === top) {
    start++;
  }
  return "..." + top.repeat(4) + ret.slice(start);
}
function toGenericString(set, base) {
  let data = set.data;
  let sign = "";
  if (set._ !== 0) {
    data = data.map((w) => ~w);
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
    sign = "-";
  }
  const limbs = [];
  for (let i = data.length - 1; i >= 0; i--) {
    limbs.push(data[i] >>> 16, data[i] & 65535);
  }
  let start = 0;
  while (start < limbs.length && limbs[start] === 0) {
    start++;
  }
  if (start === limbs.length) return "0";
  let chunkDigits = 1;
  let divisor = base;
  while (divisor * base < 2147483648) {
    divisor *= base;
    chunkDigits++;
  }
  const chunks = [];
  while (start < limbs.length) {
    let remainder = 0;
    for (let i = start; i < limbs.length; i++) {
      const current = remainder * 65536 + limbs[i];
      const quotient = Math.floor(current / divisor);
      remainder = current - quotient * divisor;
      limbs[i] = quotient;
    }
    while (start < limbs.length && limbs[start] === 0) {
      start++;
    }
    const chunk = remainder.toString(base);
    chunks.push(start < limbs.length ? chunk.padStart(chunkDigits, "0") : chunk);
  }
  return sign + chunks.reverse().join("");
}
function create(data, fill) {
  const set = Object.create(BitSet.prototype);
  set.data = data;
  set._ = fill;
  return set;
}
function startIndex(index) {
  return Math.max(0, (index != null ? index : 0) | 0);
}
var BitSet = function(param) {
  if (!(this instanceof BitSet)) {
    return new BitSet(param);
  }
  const source = param == null ? { data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], _: 0 } : operand(param);
  this.data = source === param ? source.data.slice() : source.data;
  this._ = source._ | 0;
  return this;
};
BitSet.prototype = {
  data: [],
  _: 0,
  /* ----- Single bits and ranges (mutating) ----- */
  /** Sets bit `index` to `value` (default 1). Negative indices are ignored. */
  set(index, value) {
    index = (index != null ? index : 0) | 0;
    if (index < 0) return this;
    const word = index >>> WORD_LOG;
    if (word >= this.data.length) grow(this, word + 1);
    if (value === void 0 || value) {
      this.data[word] |= 1 << index;
    } else {
      this.data[word] &= ~(1 << index);
    }
    return this;
  },
  /** Bit `index` as 0 or 1. Bits beyond the stored words are the fill bit; negative indices are 0. */
  get(index) {
    const word = this.data[index >>> WORD_LOG];
    if (word !== void 0) {
      return word >>> index & 1;
    }
    return index < 0 ? 0 : this._ & 1;
  },
  /** Sets the inclusive range `from..to` to `value` (default 1; `0`, `'0'` and `''` clear it). */
  setRange(from, to, value) {
    from |= 0;
    to |= 0;
    if (from < 0 || to < from) return this;
    const one = value === void 0 || (typeof value === "string" ? value !== "" && Number(value) !== 0 : !!value);
    updateRange(this, from, to, one ? SET : CLEAR);
    return this;
  },
  /** Clears everything (no arguments), one bit, or the inclusive range `from..to`. */
  clear(from, to) {
    if (from === void 0) {
      this.data.fill(0);
      this._ = 0;
      return this;
    }
    from |= 0;
    to = to === void 0 ? from : to | 0;
    if (from >= 0 && from <= to) {
      updateRange(this, from, to, CLEAR);
    }
    return this;
  },
  /** Toggles everything (no arguments), one bit, or the inclusive range `from..to`. */
  flip(from, to) {
    if (from === void 0) {
      const data = this.data;
      for (let i = 0; i < data.length; i++) {
        data[i] = ~data[i];
      }
      this._ = ~this._;
      return this;
    }
    from |= 0;
    to = to === void 0 ? from : to | 0;
    if (from >= 0 && from <= to) {
      updateRange(this, from, to, FLIP);
    }
    return this;
  },
  /* ----- Set algebra: immutable ----- */
  /** Bitwise complement as a new set. */
  not() {
    const out = this.data.slice();
    for (let i = 0; i < out.length; i++) {
      out[i] = ~out[i];
    }
    return create(out, ~this._);
  },
  /** Intersection as a new set. */
  and(value) {
    const result = this.clone();
    andInto(result, operand(value));
    return result;
  },
  /** Union as a new set. */
  or(value) {
    const result = this.clone();
    orInto(result, operand(value));
    return result;
  },
  /** Symmetric difference as a new set. */
  xor(value) {
    const result = this.clone();
    xorInto(result, operand(value));
    return result;
  },
  /** Difference `this ∧ ¬value` as a new set. */
  andNot(value) {
    const result = this.clone();
    andNotInto(result, operand(value));
    return result;
  },
  /* ----- Set algebra: in place ----- */
  /** In-place intersection; returns `this`. */
  andWith(value) {
    andInto(this, operand(value));
    return this;
  },
  /** In-place union; returns `this`. */
  orWith(value) {
    orInto(this, operand(value));
    return this;
  },
  /** In-place symmetric difference; returns `this`. */
  xorWith(value) {
    xorInto(this, operand(value));
    return this;
  },
  /** In-place difference; returns `this`. */
  andNotWith(value) {
    andNotInto(this, operand(value));
    return this;
  },
  /* ----- Queries without allocation ----- */
  /** True when both sets contain exactly the same bits (valid for infinite sets too). */
  equals(value) {
    return !anyBits(this, operand(value), XOR);
  },
  /** True when both sets share at least one bit. */
  intersects(value) {
    return anyBits(this, operand(value), AND);
  },
  /** True when every bit of this set is also set in `value`. */
  isSubsetOf(value) {
    return !anyBits(this, operand(value), AND_NOT);
  },
  /** True when no bit is set (and the set is finite). */
  isEmpty() {
    if (this._ !== 0) return false;
    const data = this.data;
    for (let i = 0; i < data.length; i++) {
      if (data[i] !== 0) return false;
    }
    return true;
  },
  /** Number of set bits; `Infinity` for infinite sets. */
  cardinality() {
    return this._ !== 0 ? Infinity : countWords(this.data);
  },
  /** Number of bits set in `this ∧ value`. */
  andCardinality(value) {
    return combinedCardinality(this, operand(value), AND);
  },
  /** Number of bits set in `this ∨ value`. */
  orCardinality(value) {
    return combinedCardinality(this, operand(value), OR);
  },
  /** Number of bits set in `this ⊕ value`. */
  xorCardinality(value) {
    return combinedCardinality(this, operand(value), XOR);
  },
  /** Number of bits set in `this ∧ ¬value`. */
  andNotCardinality(value) {
    return combinedCardinality(this, operand(value), AND_NOT);
  },
  /* ----- Search and navigation ----- */
  /** Lowest set index `>= from` (default 0), or -1 if there is none. */
  nextSetBit(from) {
    return scanUp(this, startIndex(from), 0);
  },
  /** Lowest clear index `>= from` (default 0), or -1 if there is none. */
  nextClearBit(from) {
    return scanUp(this, startIndex(from), -1);
  },
  /** Highest set index `<= from`, or -1 if there is none. */
  previousSetBit(from) {
    from |= 0;
    return from < 0 ? -1 : scanDown(this, from, 0);
  },
  /** Highest clear index `<= from`, or -1 if there is none. */
  previousClearBit(from) {
    from |= 0;
    return from < 0 ? -1 : scanDown(this, from, -1);
  },
  /** Number of set bits below `index`, i.e. in `0 .. index - 1`. */
  rank(index) {
    index |= 0;
    if (index <= 0) return 0;
    const data = this.data;
    const word = index >>> WORD_LOG;
    if (word >= data.length) {
      const beyond = this._ !== 0 ? index - data.length * WORD_BITS : 0;
      return countWords(data) + beyond;
    }
    const below = data[word] & ~maskFrom(index & WORD_MASK);
    return countPrefix(data, word) + popCount(below);
  },
  /** Index of the set bit with rank `k` (the `k`-th set bit, counting from 0), or -1 if there is none. */
  select(k) {
    k |= 0;
    if (k < 0) return -1;
    const data = this.data;
    for (let i = 0; i < data.length; i++) {
      const count = popCount(data[i]);
      if (k < count) {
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
  msb() {
    if (this._ !== 0) return Infinity;
    const index = scanDown(this, this.data.length * WORD_BITS - 1, 0);
    return index < 0 ? Infinity : index;
  },
  /** Number of trailing zeros, i.e. the index of the lowest set bit; `Infinity` for the empty set. */
  ntz() {
    const index = scanUp(this, 0, 0);
    return index < 0 ? Infinity : index;
  },
  /** Index of the lowest set bit; 0 for the empty set (use `ntz()` or `nextSetBit()` to tell them apart). */
  lsb() {
    const index = scanUp(this, 0, 0);
    return index < 0 ? 0 : index;
  },
  /* ----- Iteration ----- */
  /** Calls `callback` with every set index in ascending order. Throws a RangeError for infinite sets. */
  forEach(callback) {
    if (this._ !== 0) throw RangeError("Cannot enumerate an infinite BitSet");
    const data = this.data;
    for (let i = 0; i < data.length; i++) {
      const base = i * WORD_BITS;
      for (let w = data[i]; w !== 0; w &= w - 1) {
        callback(base + lowestBit(w));
      }
    }
  },
  /** Lazily yields every set index `>= from` (default 0) in ascending order; endless for infinite sets. */
  *indices(from) {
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
  [Symbol.iterator]() {
    const set = this;
    const msb = set.msb();
    const end = set._ !== 0 ? Infinity : msb === Infinity ? 0 : msb + 1;
    let index = 0;
    return {
      next() {
        if (index < end) {
          return { done: false, value: set.get(index++) };
        }
        return { done: true, value: void 0 };
      }
    };
  },
  /* ----- Conversion ----- */
  /** Copy with its own storage. */
  clone() {
    return create(this.data.slice(), this._);
  },
  /**
   * Extracts bits as a new set, shifted down to index 0.
   * - `slice()` clones.
   * - `slice(from)` keeps everything from `from` on, including an infinite run of ones.
   * - `slice(from, to)` returns the finite inclusive window `from..to`.
   * Returns `null` for a negative `from` or `to < from`.
   */
  slice(from, to) {
    if (from === void 0) return this.clone();
    from |= 0;
    if (from < 0) return null;
    const data = this.data;
    const fill = this._ | 0;
    const first = from >>> WORD_LOG;
    const offset = from & WORD_MASK;
    let words;
    if (to === void 0) {
      words = Math.max(1, data.length - first);
    } else {
      to |= 0;
      if (to < from) return null;
      words = (to - from >>> WORD_LOG) + 1;
    }
    const out = [];
    for (let src = first; src < first + words; src++) {
      const lo = src < data.length ? data[src] : fill;
      const hi = src + 1 < data.length ? data[src + 1] : fill;
      out.push(offset === 0 ? lo : lo >>> offset | hi << WORD_BITS - offset);
    }
    if (to === void 0) {
      return create(out, fill);
    }
    out[words - 1] &= maskThrough(to - from & WORD_MASK);
    return create(out, 0);
  },
  /** Indices of all set bits in ascending order; an infinite set ends with the sentinel `Infinity`. */
  toArray() {
    const data = this.data;
    const infinite = this._ !== 0;
    const out = new Array(countWords(data) + (infinite ? 1 : 0));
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
  toUint8Array(length) {
    let size;
    if (length !== void 0) {
      size = Math.max(0, length | 0);
    } else {
      if (this._ !== 0) throw RangeError("Cannot serialize an infinite BitSet without a length");
      const msb = this.msb();
      size = msb === Infinity ? 0 : (msb >>> 3) + 1;
    }
    const bytes = new Uint8Array(size);
    const data = this.data;
    for (let i = 0; i < size; i++) {
      const word = i >>> 2;
      const shift = (i & 3) << 3;
      bytes[i] = (word < data.length ? data[word] : this._) >>> shift;
    }
    return bytes;
  },
  /**
   * String in `base` 2..36 (default 2). Power-of-two bases show infinite sets as `...1111` + digits;
   * other bases show them as the negative two's-complement value.
   */
  toString(base) {
    base = (base != null ? base : 0) | 0 || 2;
    if (base < 2 || base > 36) throw SyntaxError("Invalid base");
    const powerOfTwo = (base & base - 1) === 0;
    return powerOfTwo ? toPowerOfTwoString(this, base) : toGenericString(this, base);
  }
};
BitSet.fromBinaryString = function(value) {
  return new BitSet("0b" + value);
};
BitSet.fromHexString = function(value) {
  return new BitSet("0x" + value);
};
BitSet.Random = function(length) {
  const n = length === void 0 || length < 0 ? WORD_BITS : length | 0;
  const words = Math.ceil(n / WORD_BITS);
  if (words === 0) return create([0], 0);
  const data = [];
  const crypto = globalThis.crypto;
  if (crypto) {
    const random = crypto.getRandomValues(new Int32Array(words));
    for (let i = 0; i < words; i++) {
      data.push(random[i]);
    }
  } else {
    for (let i = 0; i < words; i++) {
      data.push(Math.random() * 4294967296 | 0);
    }
  }
  const rem = n & WORD_MASK;
  if (rem !== 0) {
    data[words - 1] &= maskThrough(rem - 1);
  }
  return create(data, 0);
};
var bitset_default = BitSet;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BitSet
});
const BitSetExport = module.exports.default;
Object.defineProperty(BitSetExport, "__esModule", { value: true });
BitSetExport.default = BitSetExport;
BitSetExport.BitSet = BitSetExport;
module.exports = BitSetExport;
//# sourceMappingURL=bitset.js.map
