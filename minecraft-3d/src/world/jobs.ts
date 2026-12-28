import { VOL } from '../core/const';
import { Generator } from './generator';
import { initLight } from './light';
import { buildMesh, type Geo, type MeshInput, type MeshOut } from './mesher';

export type Job =
  | { type: 'gen'; id: number; seed: number; cx: number; cz: number; saved?: { blocks: Uint8Array; meta: Uint8Array } }
  | { type: 'mesh'; id: number; input: MeshInput };
export type Done =
  | { type: 'gen'; id: number; cx: number; cz: number; blocks: Uint8Array; meta: Uint8Array; light: Uint8Array; biome: Uint8Array }
  | { type: 'mesh'; id: number; mesh: MeshOut };

let gen: Generator | null = null;
export function runJob(j: Job): Done {
  if (j.type === 'mesh') return { type: 'mesh', id: j.id, mesh: buildMesh(j.input) };
  if (gen?.seed !== j.seed) gen = new Generator(j.seed);
  const g = gen.chunk(j.cx, j.cz);
  const { blocks, meta } = j.saved ?? g;
  const light = new Uint8Array(VOL);
  initLight(blocks, light);
  return { type: 'gen', id: j.id, cx: j.cx, cz: j.cz, blocks, meta, light, biome: g.biome };
}
export function buffersOf(d: Done): ArrayBufferLike[] {
  return d.type === 'gen'
    ? [d.blocks.buffer, d.meta.buffer, d.light.buffer, d.biome.buffer]
    : Object.values(d.mesh).flatMap((g: Geo) => [g.pos.buffer, g.uv.buffer, g.nor.buffer, g.col.buffer]);
}
