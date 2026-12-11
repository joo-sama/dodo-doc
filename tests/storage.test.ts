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
    expect(migrate(emptyData()).schemaVersion).toBe(2);
  });
  it('migrates old animal rewards to birds', () => {
    const d = migrate({ schemaVersion: 1, games: [{ id: 'a', summary: { animal: 'zebra' } }, { id: 'b', summary: { animal: 'mule' } }] });
    expect(d.games.map((g: any) => g.summary.animal)).toEqual(['dodo', 'chicken']);
    expect(d.schemaVersion).toBe(2);
  });
});
