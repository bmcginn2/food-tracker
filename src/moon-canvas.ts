// Draws the moon: a real map of its surface, lit from the side like the real thing.
// Surface and terrain: NASA's Lunar Reconnaissance Orbiter (CGI Moon Kit, NASA SVS).
import relief from './assets/moon-relief.webp';
import surface from './assets/moon-surface.webp';

const SIZE = 800;

async function pixels(url: string): Promise<Uint8ClampedArray> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, SIZE, SIZE);
  return context.getImageData(0, 0, SIZE, SIZE).data;
}

let maps: Promise<[Uint8ClampedArray, Uint8ClampedArray]> | undefined;
let drawn = -1;

/** light: 0 = new moon, 1 = full. */
export async function drawMoon(canvas: HTMLCanvasElement, light: number): Promise<void> {
  maps ??= Promise.all([pixels(surface), pixels(relief)]);
  const [color, slope] = await maps;
  if (light === drawn) return;
  drawn = light;

  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(SIZE, SIZE);
  const out = image.data;
  // Where the sun is. Behind the moon at new, off to the right while waxing, behind us at full.
  const sunZ = 2 * light - 1;
  const sunX = Math.sqrt(1 - sunZ * sunZ);

  for (let row = 0, i = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++, i += 4) {
      const x = ((column + 0.5) / SIZE) * 2 - 1;
      const y = 1 - ((row + 0.5) / SIZE) * 2;
      const distance = Math.sqrt(x * x + y * y);
      if (distance >= 1) continue;
      const z = Math.sqrt(1 - distance * distance);

      // How squarely sunlight hits this spot, tilted by the slope of the crater it's in.
      const tiltX = (slope[i] - 128) / 127;
      const sunHeight = (x + tiltX) * sunX + z * sunZ;
      const smooth = Math.min(1, Math.max(0, (x * sunX + z * sunZ + 0.06) / 0.12)); // no sun over the horizon
      const lit = sunHeight <= 0 ? 0 : Math.min(1.15, (2 * sunHeight) / (sunHeight + z)) * smooth;
      const glow = 0.11 * Math.max(0, 1 - lit); // the dark side is never quite black: that's light reflected from Earth

      out[i] = color[i] * (lit + glow);
      out[i + 1] = color[i + 1] * (lit + glow * 0.95);
      out[i + 2] = color[i + 2] * (lit + glow * 1.5);
      out[i + 3] = Math.min(1, (1 - distance) * (SIZE / 2)) * 255; // soft edge
    }
  }
  context.putImageData(image, 0, 0);
}
