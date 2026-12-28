export interface Settings { radius: number; fov: number; sens: number; volume: number; music: number; quality: number; bob: boolean; clouds: boolean }
const DEFAULTS: Settings = { radius: 10, fov: 75, sens: 1, volume: 0.8, music: 0.5, quality: 1, bob: true, clouds: true };
const KEY = 'blockcraft.settings';

const load = (): Settings => {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const out = { ...DEFAULTS } as Record<string, unknown>;
    for (const k of Object.keys(DEFAULTS)) if (typeof o[k] === typeof out[k]) out[k] = o[k];
    return out as unknown as Settings;
  } catch { return { ...DEFAULTS }; }
};
export const settings = load();
export function saveSettings(): void {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* 저장소를 못 쓰면 이번 판에만 적용된다 */ }
}
