import * as Phaser from 'phaser';
import f11 from 'galmuri/dist/Galmuri11.woff2?url';
import f9 from 'galmuri/dist/Galmuri9.woff2?url';
import { buildTextures } from './render/view';
import { Hud } from './scenes/hud';
import { Death, Pause, Sleep } from './scenes/menus';
import { Play } from './scenes/play';
import { Panorama, Title } from './scenes/title';
import { Window } from './scenes/window';
import { buildUiTexture } from './ui/kit';

const dpr = (): number => window.devicePixelRatio || 1;

class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  create(): void {
    buildTextures(this.textures);
    buildUiTexture(this.textures);
    this.scene.start('title', {});
  }
}

async function main(): Promise<void> {
  // 글꼴을 못 읽어도 기본 글꼴로 진행한다
  await Promise.allSettled([['Galmuri11', f11], ['Galmuri9', f9]].map(async ([n, u]) => { document.fonts.add(await new FontFace(n, `url(${u})`).load()); }));
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    backgroundColor: '#10131a',
    pixelArt: true,
    antialias: false,
    powerPreference: 'high-performance',
    mipmapFilter: 'NEAREST_MIPMAP_LINEAR',
    disableContextMenu: true,
    banner: false,
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, width: Math.round(innerWidth * dpr()), height: Math.round(innerHeight * dpr()), zoom: 1 / dpr() },
    scene: [Boot, Panorama, Title, Play, Hud, Window, Pause, Death, Sleep],
  });
  const fit = (): void => {
    const w = Math.max(320, Math.round(innerWidth * dpr())), h = Math.max(240, Math.round(innerHeight * dpr()));
    game.scale.zoom = 1 / dpr();
    // Phaser는 배율이 1이면 캔버스의 표시 크기를 고치지 않으므로 먼저 맞춰 둔다
    game.canvas.style.width = `${w / dpr()}px`;
    game.canvas.style.height = `${h / dpr()}px`;
    game.scale.resize(w, h);
  };
  window.addEventListener('resize', fit);
  if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
}
void main();
