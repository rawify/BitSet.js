/**
 * @license BitSet v5.4.0 12/8/2026
 * https://raw.org/software/libraries/bitset-js/
 *
 * Copyright (c) 2026, Robert Eisele (https://raw.org/)
 * Licensed under the MIT license.
 **/
export type BitSetInput = string | number | number[] | Uint8Array | BitSet | ReadOnlyBitSet | null;
export interface ReadOnlyBitSet {
    get(index: number): number;
    not(): BitSet;
    and(value: BitSetInput): BitSet;
    or(value: BitSetInput): BitSet;
    xor(value: BitSetInput): BitSet;
    andNot(value: BitSetInput): BitSet;
    equals(value: BitSetInput): boolean;
    intersects(value: BitSetInput): boolean;
    isSubsetOf(value: BitSetInput): boolean;
    isEmpty(): boolean;
    cardinality(): number;
    andCardinality(value: BitSetInput): number;
    orCardinality(value: BitSetInput): number;
    xorCardinality(value: BitSetInput): number;
    andNotCardinality(value: BitSetInput): number;
    nextSetBit(fromIndex?: number): number;
    nextClearBit(fromIndex?: number): number;
    previousSetBit(fromIndex: number): number;
    previousClearBit(fromIndex: number): number;
    rank(index: number): number;
    select(k: number): number;
    msb(): number;
    lsb(): number;
    ntz(): number;
    forEach(callback: (index: number) => void): void;
    indices(fromIndex?: number): IterableIterator<number>;
    [Symbol.iterator](): Iterator<number>;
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
    set(index?: number, value?: number): BitSet;
    setRange(fromIndex: number, toIndex: number, value?: number | string): BitSet;
    clear(fromIndex?: number, toIndex?: number): BitSet;
    flip(fromIndex?: number, toIndex?: number): BitSet;
    andWith(value: BitSetInput): BitSet;
    orWith(value: BitSetInput): BitSet;
    xorWith(value: BitSetInput): BitSet;
    andNotWith(value: BitSetInput): BitSet;
}
export interface BitSetConstructor {
    new (input?: BitSetInput): BitSet;
    (input?: BitSetInput): BitSet;
    prototype: BitSet;
    fromBinaryString(value: string): BitSet;
    fromHexString(value: string): BitSet;
    Random(length?: number): BitSet;
}
/**
 * Creates a bit set from a bit-index array, a binary/hex string, a number, a Uint8Array or another
 * bit set (copied). Callable with or without `new`.
 */
export declare const BitSet: BitSetConstructor;
export default BitSet;
