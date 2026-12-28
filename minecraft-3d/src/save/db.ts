import type { WorldSave } from '../game/session';

export interface WorldInfo { id: string; name: string; seed: number; mode: 'survival' | 'creative'; difficulty: number; created: number; played: number }
export interface WorldRecord extends WorldInfo { save: WorldSave | null }

const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (t: IDBTransaction): Promise<void> => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });

export class SaveDB {
  private db: Promise<IDBDatabase>;
  constructor(name = 'blockcraft') {
    this.db = new Promise((ok, no) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('worlds', { keyPath: 'id' });
        r.result.createObjectStore('chunks');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    this.db.catch(() => undefined);
  }
  async list(): Promise<WorldRecord[]> {
    const all = await req((await this.db).transaction('worlds').objectStore('worlds').getAll() as IDBRequest<WorldRecord[]>);
    return all.sort((a, b) => b.played - a.played);
  }
  async chunks(id: string): Promise<Map<number, Uint8Array>> {
    const st = (await this.db).transaction('chunks').objectStore('chunks');
    const range = IDBKeyRange.bound([id, -Infinity], [id, Infinity]);
    const [keys, vals] = await Promise.all([req(st.getAllKeys(range)), req(st.getAll(range))]);
    return new Map(keys.map((k, i) => [(k as [string, number])[1], vals[i] as Uint8Array]));
  }
  /** 월드 정보와 바뀐 청크를 한 번에 쓴다. 중간에 실패하면 아무것도 쓰지 않는다 */
  async put(rec: WorldRecord, chunks: Map<number, Uint8Array> = new Map()): Promise<void> {
    const t = (await this.db).transaction(['worlds', 'chunks'], 'readwrite');
    const end = done(t);
    t.objectStore('worlds').put(rec);
    for (const [k, v] of chunks) t.objectStore('chunks').put(v, [rec.id, k]);
    // 바로 이어 새로고침해도 쓰기가 끝나도록 기다리지 않고 확정한다
    t.commit();
    return end;
  }
  async remove(id: string): Promise<void> {
    const t = (await this.db).transaction(['worlds', 'chunks'], 'readwrite');
    const end = done(t);
    t.objectStore('worlds').delete(id);
    t.objectStore('chunks').delete(IDBKeyRange.bound([id, -Infinity], [id, Infinity]));
    return end;
  }
}
