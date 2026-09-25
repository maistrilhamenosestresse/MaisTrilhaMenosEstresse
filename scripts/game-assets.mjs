import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
const out = 'public/game2d/optimized';
await mkdir(out, { recursive: true });
const tiles = [];
for (let i = 1; i <= 15; i++) {
  const name = `scene-${String(i).padStart(2, '0')}`;
  await sharp(`public/game2d/backgrounds/${name}.png`).resize(1600).webp({ quality: 78 }).toFile(`${out}/${name}.webp`);
  tiles.push({ input: await sharp(`public/game2d/backgrounds/${name}.png`).resize(400, 147).png().toBuffer(), left: ((i - 1) % 3) * 400, top: Math.floor((i - 1) / 3) * 147 });
}
await sharp({ create: { width: 1200, height: 735, channels: 4, background: '#111' } }).composite(tiles).png().toFile(`${out}/catalog-scenes.png`);
const characters = ['nivea', 'estagiario', 'motorista', 'casal', 'bruxa'];
const poses = await Promise.all(characters.map(async (name, i) => ({ input: await sharp(`public/game2d/characters/${name}.png`).resize(360, 400, { fit: 'contain', background: '#111' }).png().toBuffer(), left: i * 360, top: 0 })));
await sharp({ create: { width: 1800, height: 400, channels: 4, background: '#111' } }).composite(poses).png().toFile(`${out}/catalog-characters.png`);
