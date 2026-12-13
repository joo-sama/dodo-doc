import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { getStore, _resetStoreForTests } from '../src/storage/db.ts';
import { migrate, emptyData } from '../src/storage/model.ts';

describe('IndexedDB store', () => {
  it('persists kv blobs and games across connections', async () => {
    _resetStoreForTests();
    const s = await getStore();
    expect(s.kind).toBe('indexeddb');
    await s.setKV('notebook', [{ id: 'n1' }]);
    await s.putGame({ id: 'g1', x: 1 } as any);
    await s.putGame({ id: 'g1', x: 2 } as any);
    _resetStoreForTests();
    const s2 = await getStore();
    expect(await s2.getKV('notebook')).toEqual([{ id: 'n1' }]);
    expect(await s2.allGames()).toEqual([{ id: 'g1', x: 2 }]);
    await s2.clearAll();
    expect(await s2.allGames()).toEqual([]);
  });
  it('migration keeps unknown/older data and fills missing sections', () => {
    const d = migrate({ games: [{ id: 'a' }], schemaVersion: 1, extra: 'kept' });
    expect(d.games).toHaveLength(1);
    expect(d.notebook).toEqual([]);
    expect((d as any).extra).toBe('kept');
    expect(migrate(emptyData()).schemaVersion).toBe(3);
  });
  it('migrates old animal rewards to birds', () => {
    const d = migrate({ schemaVersion: 1, games: [{ id: 'a', summary: { animal: 'zebra', normalized: 400 } }, { id: 'b', summary: { animal: 'mule', normalized: 40 } }] });
    expect(d.games.map((g: any) => g.summary.animal)).toEqual(['blackswan', 'chicken']);
    expect(d.schemaVersion).toBe(3);
  });
  it('re-awards old birds from the score', () => {
    const games = [['kiwi', 120], ['peacock', 300], ['dodo', 400], ['cassowary', 520], ['chicken', 50]].map(([a, n], i) => ({ id: `g${i}`, summary: { animal: a, normalized: n } }));
    const d = migrate({ schemaVersion: 2, games });
    expect(d.games.map((g: any) => g.summary.animal)).toEqual(['duck', 'swan', 'blackswan', 'blackswan', 'chicken']);
  });
});
