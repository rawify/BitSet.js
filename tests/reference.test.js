'use strict';

/*
 * Differential tests against a BigInt reference model. A bit set is the two's-complement integer
 * whose bits it holds: finite sets are non-negative, infinite sets (an endless run of ones) negative.
 * BigInt's &, |, ^, ~ and >> then define the expected result of every operation exactly.
 */

const assert = require('assert');
const { describe, it } = require('node:test');
const BitSet = require('bitset');

let seed = 0x9e3779b9;
function random() { // xorshift32, reproducible
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}
const int = (n) => Math.floor(random() * n);

function word() {
  switch (int(6)) {
    case 0: return 0;
    case 1: return -1;
    case 2: return 1 << int(32);
    case 3: return ~(1 << int(32));
    default: return (random() * 4294967296) | 0;
  }
}

/** Random set with 1–6 words and a random fill, built through the public surface. */
function randomSet() {
  const set = new BitSet();
  set.data = Array.from({ length: 1 + int(6) }, word);
  set._ = int(3) === 0 ? -1 : 0;
  return set;
}

function toBig(set) {
  let value = 0n;
  for (let i = set.data.length - 1; i >= 0; i--) value = (value << 32n) | BigInt(set.data[i] >>> 0);
  return set._ !== 0 ? value - (1n << BigInt(32 * set.data.length)) : value;
}

const bit = (value, index) => Number((value >> BigInt(index)) & 1n);
const popcount = (value) => value < 0n ? Infinity : value.toString(2).split('').filter((c) => c === '1').length;
const span = (set) => set.data.length * 32 + 40;
function take(iterator, count) {
  const out = [];
  for (const value of iterator) {
    if (out.length === count) break;
    out.push(value);
  }
  return out;
}

/** Parses toString() output back into the reference integer. */
function parse(string, base) {
  const digits = (s) => [...s].reduce((acc, c) => acc * BigInt(base) + BigInt(parseInt(c, base)), 0n);
  if (string.startsWith('...')) {
    const rest = string.slice(7); // '...' + four highest digits
    return digits(rest) - BigInt(base) ** BigInt(rest.length);
  }
  return string.startsWith('-') ? -digits(string.slice(1)) : digits(string);
}

describe('BitSet vs. BigInt reference', function () {

  it('combines sets exactly (immutable and in place)', function () {
    for (let round = 0; round < 3000; round++) {
      const a = randomSet(), b = randomSet();
      const A = toBig(a), B = toBig(b);
      const before = [a.data.slice(), b.data.slice()];
      const cases = [
        ['and', A & B], ['or', A | B], ['xor', A ^ B], ['andNot', A & ~B],
      ];
      for (const [op, expected] of cases) {
        assert.equal(toBig(a[op](b)), expected, op);
        assert.equal(toBig(a.clone()[op + 'With'](b)), expected, op + 'With');
        assert.equal(a[op + 'Cardinality'](b), popcount(expected), op + 'Cardinality');
      }
      assert.deepEqual([a.data, b.data], before, 'operands unchanged');
      assert.equal(toBig(a.not()), ~A, 'not');
      assert.equal(toBig(a.clone().flip()), ~A, 'flip()');
      assert.equal(a.intersects(b), (A & B) !== 0n, 'intersects');
      assert.equal(a.isSubsetOf(b), (A & ~B) === 0n, 'isSubsetOf');
      assert.equal(a.equals(b), A === B, 'equals');
      assert.equal(a.equals(a.clone()), true, 'equals clone');
      assert.equal(toBig(a.clone().orWith(a)), A, 'orWith self');
      assert.equal(toBig(a.clone().xorWith(a)), 0n, 'xorWith self');
    }
  });

  it('reads, counts and navigates bits', function () {
    for (let round = 0; round < 1500; round++) {
      const a = randomSet();
      const A = toBig(a);
      const n = span(a);
      for (let i = -2; i < n; i += 1 + int(5)) assert.equal(a.get(i), i < 0 ? 0 : bit(A, i), `get(${i})`);

      assert.equal(a.cardinality(), popcount(A));
      assert.equal(a.isEmpty(), A === 0n);

      const ones = [];
      for (let i = 0; i < n; i++) if (bit(A, i)) ones.push(i);
      const msb = A > 0n ? A.toString(2).length - 1 : Infinity;
      assert.equal(a.msb(), msb, 'msb');
      assert.equal(a.ntz(), A === 0n ? Infinity : ones[0], 'ntz');
      assert.equal(a.lsb(), A === 0n ? 0 : ones[0], 'lsb');

      const from = int(n);
      const nextSet = (i) => {
        for (; i < n; i++) if (bit(A, i)) return i;
        return A < 0n ? i : -1;
      };
      const nextClear = (i) => {
        for (; i < n; i++) if (!bit(A, i)) return i;
        return A >= 0n ? i : -1;
      };
      const prevSet = (i) => {
        for (; i >= 0; i--) if (bit(A, i)) return i;
        return -1;
      };
      const prevClear = (i) => {
        for (; i >= 0; i--) if (!bit(A, i)) return i;
        return -1;
      };
      assert.equal(a.nextSetBit(from), nextSet(from), `nextSetBit(${from})`);
      assert.equal(a.nextClearBit(from), nextClear(from), `nextClearBit(${from})`);
      assert.equal(a.previousSetBit(from), prevSet(from), `previousSetBit(${from})`);
      assert.equal(a.previousClearBit(from), prevClear(from), `previousClearBit(${from})`);
      assert.equal(a.previousSetBit(-1), -1);

      // rank: set bits below an index; select: index of the k-th set bit.
      const rankAt = int(n + 1);
      assert.equal(a.rank(rankAt), ones.filter((i) => i < rankAt).length, `rank(${rankAt})`);
      assert.equal(a.rank(n + 100), A >= 0n ? ones.length : ones.length + 100, 'rank beyond the stored words');
      assert.equal(a.rank(0), 0);
      if (ones.length) {
        const k = int(ones.length);
        assert.equal(a.select(k), ones[k], `select(${k})`);
        assert.equal(a.rank(a.select(k)), k, 'rank(select(k)) === k');
      }
      assert.equal(a.select(-1), -1);
      if (A >= 0n) assert.equal(a.select(ones.length), -1, 'select past the end');
      else assert.equal(a.get(a.select(ones.length + 3)), 1, 'select into the infinite run');

      // indices(from) and fixed-length byte export (also for infinite sets)
      const firstFour = [];
      for (let i = from; firstFour.length < 4 && i < n + 200; i++) if (bit(A, i)) firstFour.push(i);
      assert.deepEqual(take(a.indices(from), 4), firstFour, `indices(${from})`);
      const length = int(30);
      const bytes = a.toUint8Array(length);
      assert.equal(bytes.length, length);
      for (let i = 0; i < length * 8; i++) assert.equal((bytes[i >> 3] >> (i & 7)) & 1, bit(A, i), `toUint8Array(${length}) bit ${i}`);

      if (A >= 0n) {
        const listed = [];
        a.forEach((i) => listed.push(i));
        assert.deepEqual(listed, ones);
        assert.deepEqual(a.toArray(), ones);
        assert.deepEqual([...a.indices()], ones);
        assert.equal(toBig(new BitSet(a.toUint8Array())), A, 'Uint8Array round trip');
        assert.deepEqual([...a], A === 0n ? [] : Array.from({ length: msb + 1 }, (_, i) => bit(A, i)));
      } else {
        assert.deepEqual(a.toArray().slice(0, -1), ones.filter((i) => i < a.data.length * 32));
        assert.equal(a.toArray().at(-1), Infinity);
        assert.throws(() => a.forEach(() => {}), RangeError);
        assert.throws(() => a.toUint8Array(), RangeError);
        const it = a.indices();
        const firstFive = [];
        for (let i = 0; firstFive.length < 5; i++) if (bit(A, i)) firstFive.push(i);
        assert.deepEqual(Array.from({ length: 5 }, () => it.next().value), firstFive);
      }
    }
  });

  it('updates ranges and single bits in place', function () {
    for (let round = 0; round < 3000; round++) {
      const a = randomSet();
      const A = toBig(a);
      const n = span(a);
      const from = int(n), to = from + int(80);
      const mask = ((1n << BigInt(to - from + 1)) - 1n) << BigInt(from);
      const one = 1n << BigInt(from);

      assert.equal(toBig(a.clone().setRange(from, to)), A | mask, `setRange(${from}, ${to})`);
      assert.equal(toBig(a.clone().setRange(from, to, 0)), A & ~mask, 'setRange 0');
      assert.equal(toBig(a.clone().setRange(from, to, '0')), A & ~mask, "setRange '0'");
      assert.equal(toBig(a.clone().clear(from, to)), A & ~mask, 'clear range');
      assert.equal(toBig(a.clone().flip(from, to)), A ^ mask, 'flip range');
      assert.equal(toBig(a.clone().set(from)), A | one, 'set');
      assert.equal(toBig(a.clone().set(from, 0)), A & ~one, 'set 0');
      assert.equal(toBig(a.clone().clear(from)), A & ~one, 'clear bit');
      assert.equal(toBig(a.clone().flip(from)), A ^ one, 'flip bit');
      assert.equal(toBig(a.clone().clear()), 0n, 'clear all');
    }
  });

  it('slices exactly', function () {
    for (let round = 0; round < 3000; round++) {
      const a = randomSet();
      const A = toBig(a);
      const from = int(span(a)), to = from + int(100);
      assert.equal(toBig(a.slice(from)), A >> BigInt(from), `slice(${from})`);
      assert.equal(toBig(a.slice(from, to)), (A >> BigInt(from)) & ((1n << BigInt(to - from + 1)) - 1n), `slice(${from}, ${to})`);
    }
    assert.equal(new BitSet(5).slice(-1), null);
    assert.equal(new BitSet(5).slice(3, 2), null);
  });

  it('prints and parses every base', function () {
    for (let round = 0; round < 800; round++) {
      const a = randomSet();
      const A = toBig(a);
      for (let base = 2; base <= 36; base++) {
        const string = a.toString(base);
        assert.equal(parse(string, base), A, `toString(${base}) = ${string}`);
        if (A >= 0n) assert.equal(string, A.toString(base), `toString(${base})`);
        else if ((base & (base - 1)) !== 0) assert.equal(string, A.toString(base), `negative toString(${base})`);
      }
      if (A >= 0n) {
        assert.equal(toBig(new BitSet(A.toString(2))), A, 'binary round trip');
        assert.equal(toBig(BitSet.fromHexString(A.toString(16))), A, 'hex round trip');
      }
    }
  });

  it('parses numbers and rejects malformed input', function () {
    for (const value of [0, 1, 2 ** 31, 2 ** 32 - 1, 2 ** 32, 2 ** 40 + 5, Number.MAX_SAFE_INTEGER]) {
      assert.equal(toBig(new BitSet(value)), BigInt(value), String(value));
    }
    assert.equal(new BitSet(-1).toString(2), '1'.repeat(32));
    assert.throws(() => new BitSet(2 ** 60), RangeError);
    assert.throws(() => new BitSet(-(2 ** 40)), RangeError);
    assert.throws(() => new BitSet(NaN), SyntaxError);
    for (const bad of ['', '0b', '0x', '0b12', '0xfg', '012', 'abc', ' 101']) {
      assert.throws(() => new BitSet(bad), SyntaxError, JSON.stringify(bad));
    }
    assert.throws(() => new BitSet([1, -1]), SyntaxError);
    assert.equal(new BitSet('0XFF').toString(16), 'ff');
    assert.equal(new BitSet('0B101').toString(), '101');
  });

  it('fixes the reported regressions', function () {
    assert.equal(new BitSet('0x100000000').toString(8), '40000000000');
    assert.equal(new BitSet('0x100000000').toString(32), '4000000');
    assert.equal(new BitSet().setRange(0, 31).cardinality(), 32);
    assert.equal(new BitSet().flip(32, 63).cardinality(), 32);
    assert.equal(new BitSet(-1).clear(0, 31).cardinality(), 0);
    assert.equal(new BitSet([Infinity]).or([100]).get(50), 1);
    assert.equal(new BitSet([Infinity]).lsb(), 32);
    assert.equal(new BitSet([Infinity]).ntz(), 32);
    assert.equal(new BitSet(5).not().toString(16), '...ffffa');
    assert.equal(new BitSet(5).not().toString(10), '-6');
    assert.equal(new BitSet(5).slice(0).data.length, 1);
    const random = BitSet.Random(70);
    assert.ok(random.msb() < 70 || random.isEmpty());
    assert.equal(BitSet.Random(0).isEmpty(), true);
  });
});
