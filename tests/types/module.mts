import BitSet, { BitSet as NamedBitSet, type ReadOnlyBitSet } from '../../dist/bitset.mjs';

const set = new BitSet([1, 3, 5]);
const callable = BitSet('0xff');
const named = NamedBitSet(7);
const readonly: ReadOnlyBitSet = set;

void callable;
void named;
void readonly;

const other = new BitSet([2, 3]);
const navigation: number = set.nextSetBit(0) + set.nextClearBit() + set.previousSetBit(9) + set.previousClearBit(9);
const queries: boolean = set.intersects(other) && set.isSubsetOf([1, 3, 5, 7]);
const counts: number = set.andCardinality(other) + set.orCardinality(other) + set.xorCardinality(other) + set.andNotCardinality(other);
const bytes: Uint8Array = set.toUint8Array();
const fixedBytes: Uint8Array = set.not().toUint8Array(4);
const ranked: number = set.rank(4) + set.select(1);
const fromThree: number[] = [...set.indices(3)];
const positions: number[] = [...set.indices()];
set.forEach((index: number) => void index);
const chained: BitSet = set.clone().andWith(other).orWith('0b1').xorWith(4).andNotWith(other);

void navigation;
void queries;
void counts;
void bytes;
void fixedBytes;
void ranked;
void fromThree;
void positions;
void chained;
