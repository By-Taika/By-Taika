// Turns profile/avatar.png (a cut-out made by make-avatar.swift) into an N x N
// grid of brightness levels. Transparent cells come back as -1 (empty squares).
// Brightness is binned by quantiles inside the face, softened by `contrast`
// (1 = pure quantiles, 0 = plain linear brightness). `clarity` lifts local
// contrast first, so eyes and mouth survive the coarse grid.
import sharp from 'sharp';

const SUB = 10; // sample pixels per cell edge

export async function avatarGrid(file, { grid = 40, shades = 7, contrast = 0.6, clarity = 3 } = {}) {
  const N = grid;
  const S = N * SUB;
  const { data } = await sharp(file).resize(S, S, { fit: 'cover' }).clahe({ width: S / 4, height: S / 4, maxSlope: clarity }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  const bright = new Float64Array(N * N);
  const inside = new Array(N * N).fill(false);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let lum = 0;
      let alpha = 0;
      for (let yy = y * SUB; yy < (y + 1) * SUB; yy++) {
        for (let xx = x * SUB; xx < (x + 1) * SUB; xx++) {
          const i = (yy * S + xx) * 4;
          const a = data[i + 3] / 255;
          lum += a * (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
          alpha += a;
        }
      }
      const k = y * N + x;
      inside[k] = alpha / (SUB * SUB) >= 0.5;
      bright[k] = alpha ? lum / alpha : 0;
    }
  }

  const values = [...bright].filter((_, k) => inside[k]).sort((a, b) => a - b);
  if (!values.length) throw new Error(`${file}: nothing left after removing the background`);
  const lo = values[Math.floor(values.length * 0.02)];
  const hi = values[Math.floor(values.length * 0.98)];
  const cuts = Array.from({ length: shades - 1 }, (_, i) => {
    const f = (i + 1) / shades;
    return contrast * values[Math.floor(f * values.length)] + (1 - contrast) * (lo + f * (hi - lo));
  });

  const levels = new Int8Array(N * N);
  for (let k = 0; k < N * N; k++) {
    let lv = -1;
    if (inside[k]) {
      lv = 0;
      while (lv < shades - 1 && bright[k] > cuts[lv]) lv++;
    }
    levels[k] = lv;
  }
  return { N, levels, foreground: values.length };
}
