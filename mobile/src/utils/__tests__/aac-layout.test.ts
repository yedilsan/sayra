import { chunkIntoColumns, rowsThatFit } from '@/utils/aac-layout';

describe('chunkIntoColumns', () => {
  it('fills each column top to bottom, the last one may be short', () => {
    expect(chunkIntoColumns([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('gives no columns for no tiles', () => {
    expect(chunkIntoColumns([], 4)).toEqual([]);
  });
});

describe('rowsThatFit', () => {
  // A row is a 116 px tile plus a 12 px gap; the zone has 12 px padding top and bottom.
  it('adds a row only when the whole tile fits inside the padding', () => {
    expect(rowsThatFit(267)).toBe(1);
    expect(rowsThatFit(268)).toBe(2);
    expect(rowsThatFit(396)).toBe(3);
    expect(rowsThatFit(524)).toBe(4);
  });

  it('never shows fewer than one or more than four rows', () => {
    expect(rowsThatFit(0)).toBe(1);
    expect(rowsThatFit(-50)).toBe(1);
    expect(rowsThatFit(10_000)).toBe(4);
  });
});
