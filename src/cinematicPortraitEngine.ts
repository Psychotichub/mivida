import {
  MICRO_TEXT_BANKS,
  MULTILINGUAL_LOVE_WALL,
  type ColorRevealMode,
  type TextLayerMode,
} from './loveContent';

export interface MaskedPortraitLayers {
  width: number;
  height: number;
  monoCanvas: HTMLCanvasElement;
  colorCanvas: HTMLCanvasElement;
  rawCanvas: HTMLCanvasElement;
}

export interface SwirlPhraseParticle {
  text: string;
  isItalic: boolean;
  // Exact normalized pixel position inside the portrait box [0..1]
  targetNx: number;
  targetNy: number;
  // Full-screen starting position in normalized viewport space [-0.08..1.08]
  startVx: number;
  startVy: number;
  // Gentle orbital drift parameters during the opening ocean phase
  swirlAngle: number;
  swirlRadius: number;
  turns: number;
  startRot: number;
  // Font sizing from lush full-screen start down to razor-sharp target micro-line
  startSize: number;
  endSize: number;
  // Wave arrival timing (seconds)
  delay: number;
  duration: number;
  // Vibrant opening color -> exact sampled portrait pixel color
  startR: number;
  startG: number;
  startB: number;
  endR: number;
  endG: number;
  endB: number;
  lum: number;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

/**
 * Generates razor-sharp edge-to-edge micro-text buffers masked by calibrated
 * monochrome silver & full-color versions of the portrait (matching the
 * crisp photographic micro-typography look in the reference video).
 */
export function buildMaskedPortraitLayers(
  img: HTMLImageElement,
  textMode: TextLayerMode
): MaskedPortraitLayers {
  // Smartly scale longest side to crisp Full-HD dimensions for both vertical 9:16 and landscape photos
  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const isVertical = natH > natW;
  const aspect = natH / natW;
  const width = isVertical ? 1080 : 1632;
  const height = Math.round(width * aspect);

  // 1. Build pure white dense micro-text canvas
  const textMask = document.createElement('canvas');
  textMask.width = width;
  textMask.height = height;
  const tctx = textMask.getContext('2d');

  if (tctx) {
    tctx.clearRect(0, 0, width, height);
    tctx.fillStyle = '#ffffff';
    tctx.textBaseline = 'top';
    tctx.textAlign = 'left';

    const phrases = MICRO_TEXT_BANKS[textMode];
    // Ultra-fine crisp micro-text dimensions scaled harmoniously for portrait vs landscape
    const fontSize = isVertical
      ? textMode === 'quotes'
        ? 9.2
        : 8.8
      : textMode === 'quotes'
        ? 9.6
        : 9.4;
    const lineHeight = isVertical ? 9.6 : 10.0;
    const sep = '   ';

    // Stagger rows organically so edges blend naturally with zero repeating stripes
    let rowIdx = 0;
    let phraseCursor = 0;

    for (let y = -2; y < height + lineHeight; y += lineHeight) {
      let x = -((rowIdx * 53) % 160);
      while (x < width + 60) {
        const phrase = phrases[phraseCursor % phrases.length];
        const isItalic =
          phrase.toLowerCase().includes('mi vida') ||
          phrase.toLowerCase().includes('je t') ||
          phrase.toLowerCase().includes('ti amo') ||
          phrase.toLowerCase().includes('mahal');

        if (isItalic) {
          tctx.font = `italic 600 ${fontSize + 0.8}px "Cormorant Garamond", Georgia, serif`;
        } else {
          tctx.font = `600 ${fontSize - 0.6}px "Plus Jakarta Sans", system-ui, sans-serif`;
        }

        const chunk = phrase + sep;
        tctx.fillText(chunk, x, y);
        x += tctx.measureText(chunk).width;
        phraseCursor += 1 + (rowIdx % 2 === 0 ? 0 : 0);
      }
      // Offset starting phrase per row for organic tapestry variation
      phraseCursor = (phraseCursor + 3 + (rowIdx % 5)) % phrases.length;
      rowIdx += 1;
    }
  }

  // 2. Sample & calibrate source image into raw, silver-monochrome, and rich color buffers
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = width;
  rawCanvas.height = height;
  const rctx = rawCanvas.getContext('2d');
  if (rctx) {
    rctx.imageSmoothingEnabled = true;
    rctx.imageSmoothingQuality = 'high';
    rctx.drawImage(img, 0, 0, width, height);
  }

  // Create calibrated pixel buffers at half-res first for blazing-fast load, then upscale smoothly
  const calW = Math.min(820, width);
  const calH = Math.round(calW * aspect);
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = calW;
  sampleCanvas.height = calH;
  const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  const grayImgCanvas = document.createElement('canvas');
  grayImgCanvas.width = calW;
  grayImgCanvas.height = calH;
  const gctx = grayImgCanvas.getContext('2d');

  const colorImgCanvas = document.createElement('canvas');
  colorImgCanvas.width = calW;
  colorImgCanvas.height = calH;
  const cctx = colorImgCanvas.getContext('2d');

  if (sctx && gctx && cctx) {
    sctx.drawImage(img, 0, 0, calW, calH);
    const src = sctx.getImageData(0, 0, calW, calH);
    const grayOut = gctx.createImageData(calW, calH);
    const colorOut = cctx.createImageData(calW, calH);

    const sd = src.data;
    const gd = grayOut.data;
    const cd = colorOut.data;

    for (let i = 0; i < sd.length; i += 4) {
      const r0 = sd[i] / 255;
      const g0 = sd[i + 1] / 255;
      const b0 = sd[i + 2] / 255;

      // Photographic monochrome silver-halide calibration (crisp ivory skin, dark sculptural hair)
      let lum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      lum = Math.pow(lum, 0.88);
      lum = (lum - 0.44) * 1.28 + 0.48;
      // Keep deep black shadows faintly legible as whisper-gray letters so typography runs edge-to-edge
      lum = Math.max(0.11, Math.min(1.0, lum));
      const silverR = clampByte(lum * 255 * 1.0);
      const silverG = clampByte(lum * 255 * 0.99);
      const silverB = clampByte(lum * 255 * 0.98);

      gd[i] = silverR;
      gd[i + 1] = silverG;
      gd[i + 2] = silverB;
      gd[i + 3] = 255;

      // Rich warm color calibration for spotlight reveal (so lips, skin, eyes & white flowers glow!)
      let cr = Math.pow(r0, 0.82);
      let cg = Math.pow(g0, 0.82);
      let cb = Math.pow(b0, 0.82);
      cr = (cr - 0.48) * 1.18 + 0.5;
      cg = (cg - 0.48) * 1.18 + 0.5;
      cb = (cb - 0.48) * 1.18 + 0.5;
      const cl = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      const sat = 1.42;
      cr = cl + (cr - cl) * sat;
      cg = cl + (cg - cl) * sat;
      cb = cl + (cb - cl) * sat;
      // Subtle floor so hair letters remain visible inside spotlight
      const floor = 0.14;
      cd[i] = clampByte(Math.max(floor, cr) * 255 * 1.05);
      cd[i + 1] = clampByte(Math.max(floor * 0.92, cg) * 255 * 0.99);
      cd[i + 2] = clampByte(Math.max(floor * 0.92, cb) * 255 * 0.96);
      cd[i + 3] = 255;
    }

    gctx.putImageData(grayOut, 0, 0);
    cctx.putImageData(colorOut, 0, 0);
  }

  // 3. Mask the silver & color photo layers precisely onto the white micro-text mask
  const monoCanvas = document.createElement('canvas');
  monoCanvas.width = width;
  monoCanvas.height = height;
  const mctx = monoCanvas.getContext('2d');
  if (mctx) {
    mctx.fillStyle = '#050505';
    mctx.fillRect(0, 0, width, height);

    const masked = document.createElement('canvas');
    masked.width = width;
    masked.height = height;
    const xctx = masked.getContext('2d');
    if (xctx) {
      xctx.drawImage(textMask, 0, 0);
      xctx.globalCompositeOperation = 'source-in';
      xctx.imageSmoothingEnabled = true;
      xctx.imageSmoothingQuality = 'high';
      xctx.drawImage(grayImgCanvas, 0, 0, width, height);

      // Tiny whisper of the underlying monochrome photo for velvety depth (gives the exact reel glow)
      mctx.globalAlpha = 0.16;
      mctx.drawImage(grayImgCanvas, 0, 0, width, height);
      mctx.globalAlpha = 1;
      mctx.drawImage(masked, 0, 0);
    }
  }

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const kctx = colorCanvas.getContext('2d');
  if (kctx) {
    kctx.clearRect(0, 0, width, height);
    const maskedColor = document.createElement('canvas');
    maskedColor.width = width;
    maskedColor.height = height;
    const yctx = maskedColor.getContext('2d');
    if (yctx) {
      yctx.drawImage(textMask, 0, 0);
      yctx.globalCompositeOperation = 'source-in';
      yctx.imageSmoothingEnabled = true;
      yctx.imageSmoothingQuality = 'high';
      yctx.drawImage(colorImgCanvas, 0, 0, width, height);

      // Soft warm color bloom undertone inside the spotlight (mirrors the reel's glowing rose-gold lips/eyes)
      kctx.globalAlpha = 0.34;
      kctx.drawImage(colorImgCanvas, 0, 0, width, height);
      kctx.globalAlpha = 1;
      kctx.drawImage(maskedColor, 0, 0);
    }
  }

  return {
    width,
    height,
    monoCanvas,
    colorCanvas,
    rawCanvas,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Generates ~512 full-screen love-letter phrases blanketing the entire viewport
 * at t=0, each attached directly to an exact (nx, ny) pixel coordinate and
 * sampled luminance of the portrait. Uses a balanced count & generous readable
 * scale so every frame runs silky-smooth at 60-120fps.
 */
export function buildSwirlParticles(
  img?: HTMLImageElement | null,
  textMode: TextLayerMode = 'mivida'
): SwirlPhraseParticle[] {
  const isVert =
    img && img.naturalWidth > 0 && img.naturalHeight > img.naturalWidth;
  const cols = isVert ? 12 : 16;
  const rows = isVert ? 42 : 32;
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  let pixels: Uint8ClampedArray | null = null;

  if (img && img.naturalWidth > 0 && sctx) {
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(img, 0, 0, cols, rows);
    pixels = sctx.getImageData(0, 0, cols, rows).data;
  }

  const pool =
    textMode === 'quotes'
      ? [
          ...MICRO_TEXT_BANKS.quotes.map((t, i) => ({
            text: t.length > 22 ? t.split(' ').slice(0, 3).join(' ') : t,
            color: MULTILINGUAL_LOVE_WALL[i % MULTILINGUAL_LOVE_WALL.length].color,
            isItalic: i % 2 === 1,
          })),
        ]
      : textMode === 'mivida'
        ? [
            { text: 'I love you', color: '#f7d06b', isItalic: false },
            { text: 'mi vida', color: '#f28fa3', isItalic: true },
            { text: 'i love you', color: '#ff9d7e', isItalic: false },
            { text: 'Mi Vida', color: '#cbb0f8', isItalic: true },
            { text: 'I love you', color: '#f5b870', isItalic: false },
            { text: 'mi vida', color: '#ef86a4', isItalic: true },
          ]
        : MULTILINGUAL_LOVE_WALL;

  const particles: SwirlPhraseParticle[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const idx = row * cols + col;
      const r1 = seededRandom(idx * 1.37 + 0.19);
      const r2 = seededRandom(idx * 2.91 + 0.73);
      const r3 = seededRandom(idx * 4.17 + 1.41);
      const r4 = seededRandom(idx * 6.03 + 2.09);

      const item = pool[(idx + Math.floor(r1 * pool.length)) % pool.length];
      const [startR, startG, startB] = hexToRgb(item.color);

      const targetNx = (col + 0.5) / cols;
      const targetNy = (row + 0.5) / rows;

      let lum = 0.55;
      if (pixels) {
        const pIdx = idx * 4;
        const r0 = pixels[pIdx] / 255;
        const g0 = pixels[pIdx + 1] / 255;
        const b0 = pixels[pIdx + 2] / 255;
        let l = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
        l = Math.pow(l, 0.86);
        l = (l - 0.44) * 1.3 + 0.48;
        lum = Math.max(0.14, Math.min(1.0, l));
      }

      const endR = clampByte(lum * 255 * 1.0);
      const endG = clampByte(lum * 255 * 0.99);
      const endB = clampByte(lum * 255 * 0.97);

      const distFromFace = Math.hypot(targetNx - 0.56, (targetNy - 0.4) * 0.85);
      let startVx: number;
      let startVy: number;
      let delay: number;
      let duration: number;
      let swirlAngle: number;
      let swirlRadius: number;
      let turns: number;
      let startRot: number;
      let startSize: number;

      if (textMode === 'languages') {
        // Vertical waterfall cascade: staggered silk columns streaming down from above
        const colWave = Math.sin((col / cols) * Math.PI * 2.2) * 0.5 + 0.5;
        startVx = -0.02 + ((col + (r1 - 0.5) * 0.35) / cols) * 1.04;
        startVy = -0.22 - ((rows - row) / rows) * 0.85 - r2 * 0.38;
        delay = 0.08 + colWave * 0.72 + ((rows - row) / rows) * 0.92 + r3 * 0.35;
        duration = 2.05 + r4 * 0.65;
        swirlAngle = (col / cols) * Math.PI * 4 + r2 * 0.8;
        swirlRadius = 0.03 + r1 * 0.045;
        turns = 0;
        startRot = 0; // Crisp upright rain streams
        startSize = 14 + Math.round(r2 * 10);
      } else if (textMode === 'quotes') {
        // Horizontal love-letter weave: alternating left/right lines writing themselves top-to-bottom
        const fromLeft = row % 2 === 0;
        startVx = fromLeft
          ? -0.28 - (1 - targetNx) * 0.55 - r1 * 0.25
          : 1.28 + targetNx * 0.55 + r1 * 0.25;
        startVy = Math.max(
          -0.04,
          Math.min(1.04, targetNy + (r2 - 0.5) * 0.08)
        );
        // Write gently from top line down to bottom line like a handwritten page
        delay = 0.14 + targetNy * 1.45 + Math.abs(targetNx - 0.5) * 0.35 + r3 * 0.32;
        duration = 2.0 + r4 * 0.55;
        swirlAngle = fromLeft ? 0 : Math.PI;
        swirlRadius = 0.035 + r2 * 0.045;
        turns = 0.15;
        startRot = (fromLeft ? -0.11 : 0.11) * (0.6 + r4 * 0.8);
        startSize = 15 + Math.round(r2 * 11);
      } else {
        // Mi Vida classic: full-viewport edge-to-edge cosmic spiral ocean
        startVx = -0.05 + ((col + (r1 - 0.5) * 1.8) / cols) * 1.1;
        startVy = -0.05 + ((row + (r2 - 0.5) * 2.0) / rows) * 1.1;
        delay = 0.28 + (1 - Math.min(1, distFromFace * 1.3)) * 0.9 + r3 * 0.85;
        duration = 2.5 + r4 * 0.8;
        const arm = idx % 3;
        swirlAngle =
          (arm * Math.PI * 2) / 3 + distFromFace * 3.8 + (r2 - 0.5) * 1.2;
        swirlRadius = 0.08 + r1 * 0.24;
        turns = 0.42 + r3 * 0.48;
        startRot = (r4 - 0.5) * 0.42;
        startSize = 16 + Math.round(r2 * 14);
      }

      const endSize = 10.0 + lum * 2.2;

      particles.push({
        text: item.text,
        isItalic: Boolean(item.isItalic),
        targetNx,
        targetNy,
        startVx,
        startVy,
        swirlAngle,
        swirlRadius,
        turns,
        startRot,
        startSize,
        endSize,
        delay,
        duration,
        startR,
        startG,
        startB,
        endR,
        endG,
        endB,
        lum,
      });
    }
  }

  return particles;
}

// C2-continuous smootherstep: zero velocity AND zero acceleration at start and end (zero jerk!)
function smootherstep(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

// Constant GPU-cached font size for both passes so browser NEVER re-rasterizes fonts per particle!
const BASE_SWIRL_FONT_PX = 24;

/**
 * Renders the full-screen love-letter ocean swirling smoothly and attaching
 * onto every exact pixel coordinate of the portrait rectangle at 60-120fps.
 */
export function renderSwirlIntro(
  ctx: CanvasRenderingContext2D,
  particles: SwirlPhraseParticle[],
  elapsed: number,
  totalIntroDuration: number,
  viewW: number,
  viewH: number,
  dpr: number,
  portDrawX: number,
  portDrawY: number,
  portDrawW: number,
  portDrawH: number,
  textMode: TextLayerMode = 'mivida'
): void {
  const minDim = Math.min(viewW, viewH);

  // Soft ambient backdrop tuned uniquely to each button's animation style
  const haloFade = Math.max(0, 1 - elapsed / (totalIntroDuration * 0.82));
  if (haloFade > 0.01) {
    if (textMode === 'languages') {
      // Shimmering vertical aurora curtains for the global waterfall rain
      const aurora = ctx.createLinearGradient(0, 0, viewW, viewH);
      aurora.addColorStop(0, `rgba(182, 160, 245, ${(0.14 * haloFade).toFixed(3)})`);
      aurora.addColorStop(0.5, `rgba(247, 208, 107, ${(0.09 * haloFade).toFixed(3)})`);
      aurora.addColorStop(1, `rgba(242, 143, 163, ${(0.12 * haloFade).toFixed(3)})`);
      ctx.fillStyle = aurora;
      ctx.fillRect(0, 0, viewW, viewH);
    } else if (textMode === 'quotes') {
      // Warm blush heartbeat ring pulsing softly outward from her face
      const ringProgress = Math.min(1, elapsed / (totalIntroDuration * 0.88));
      const ringRadius = minDim * (0.08 + ringProgress * 0.62);
      const grad = ctx.createRadialGradient(
        viewW * 0.54,
        viewH * 0.44,
        Math.max(0, ringRadius * 0.2),
        viewW * 0.54,
        viewH * 0.44,
        ringRadius
      );
      grad.addColorStop(0, `rgba(255, 196, 178, ${(0.18 * haloFade).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(242, 155, 159, ${(0.11 * haloFade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(5, 5, 5, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);

      // Delicate glowing line-guide sweeping down like a handwritten letter
      const lineY = portDrawY + smootherstep(Math.min(1, elapsed / 4.2)) * portDrawH;
      const lineGrad = ctx.createLinearGradient(portDrawX, 0, portDrawX + portDrawW, 0);
      lineGrad.addColorStop(0, 'rgba(242, 155, 159, 0)');
      lineGrad.addColorStop(0.5, `rgba(247, 208, 107, ${(0.22 * haloFade).toFixed(3)})`);
      lineGrad.addColorStop(1, 'rgba(242, 155, 159, 0)');
      ctx.fillStyle = lineGrad;
      ctx.fillRect(portDrawX, lineY - 1.5, portDrawW, 3);
    } else {
      const grad = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.48,
        0,
        viewW * 0.5,
        viewH * 0.48,
        minDim * 0.62
      );
      grad.addColorStop(0, `rgba(242, 143, 163, ${(0.17 * haloFade).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(247, 208, 107, ${(0.065 * haloFade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(5, 5, 5, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  // Smooth C2 handoff fade as razor-sharp masked layer underneath locks in
  const handoffStart = totalIntroDuration - 1.25;
  const handoffRaw =
    elapsed > handoffStart
      ? Math.max(0, 1 - (elapsed - handoffStart) / 1.25)
      : 1;
  const handoffFade = smootherstep(handoffRaw);
  if (handoffFade <= 0.004) return;

  const enterAlpha = smootherstep(Math.min(1, elapsed / 0.75));

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Only 2 font switches TOTAL per frame -> 100% GPU glyph cache hit rate!
  for (let pass = 0; pass < 2; pass += 1) {
    const wantItalic = pass === 1;
    ctx.font = wantItalic
      ? `italic 600 ${BASE_SWIRL_FONT_PX}px "Cormorant Garamond", Georgia, serif`
      : `600 ${BASE_SWIRL_FONT_PX}px "Cormorant Garamond", Georgia, serif`;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.isItalic !== wantItalic) continue;

      const rawT =
        elapsed <= p.delay
          ? 0
          : elapsed >= p.delay + p.duration
            ? 1
            : (elapsed - p.delay) / p.duration;

      const ePos = smootherstep(rawT);
      const remain = 1 - ePos;

      const tx = portDrawX + p.targetNx * portDrawW;
      const ty = portDrawY + p.targetNy * portDrawH;

      let x: number;
      let y: number;

      if (textMode === 'languages') {
        // Shimmering vertical rain falling smoothly with gentle silk sway
        const sx = p.startVx * viewW;
        const sy = p.startVy * viewH + Math.min(elapsed, p.delay) * viewH * 0.14;
        const swayBell = Math.sin(ePos * Math.PI);
        const sway =
          Math.sin(elapsed * 2.1 + p.swirlAngle) *
          p.swirlRadius *
          minDim *
          0.42 *
          swayBell;
        x = sx + (tx - sx) * ePos + sway;
        y = sy + (ty - sy) * ePos;
      } else if (textMode === 'quotes') {
        // Alternating left/right love-letter lines sweeping horizontally across the canvas
        const sx = p.startVx * viewW;
        const sy = p.startVy * viewH;
        const lift = Math.sin(ePos * Math.PI) * Math.sin(p.swirlAngle + p.targetNy * 6) * 20;
        // Fast crisp horizontal glide that cushions smoothly onto its exact slot
        const xEase = 1 - Math.pow(1 - rawT, 3.2);
        x = sx + (tx - sx) * xEase;
        y = sy + (ty - sy) * ePos + lift;
      } else {
        // Mi Vida classic: sinusoidal 3-arm spiral vortex
        const driftAmp = remain * remain * p.swirlRadius * minDim * 0.16;
        const driftPhase = elapsed * 0.78 + p.swirlAngle;
        const sx = p.startVx * viewW + Math.sin(driftPhase) * driftAmp;
        const sy = p.startVy * viewH + Math.cos(driftPhase * 0.86) * driftAmp * 0.85;
        const swirlBell = Math.sin(ePos * Math.PI);
        const swirlAmp = swirlBell * swirlBell * p.swirlRadius * minDim * 0.42;
        const arcAngle = p.swirlAngle + ePos * Math.PI * 2 * p.turns;
        x = sx + (tx - sx) * ePos + Math.cos(arcAngle) * swirlAmp;
        y = sy + (ty - sy) * ePos + Math.sin(arcAngle) * swirlAmp * 0.74;
      }

      // Smooth color transition from vibrant phrase tint -> exact sampled portrait pixel shade
      const colorMix = ePos;
      const r = Math.round(p.startR + (p.endR - p.startR) * colorMix);
      const g = Math.round(p.startG + (p.endG - p.startG) * colorMix);
      const b = Math.round(p.startB + (p.endB - p.startB) * colorMix);

      const scale =
        (p.startSize + (p.endSize - p.startSize) * ePos) / BASE_SWIRL_FONT_PX;
      const rot = p.startRot * remain;

      const settledAlpha = 0.28 + p.lum * 0.72;
      const alpha =
        enterAlpha *
        handoffFade *
        (0.84 * remain + settledAlpha * ePos);

      if (alpha <= 0.02) continue;

      // Direct 2D affine matrix transform — zero save/restore stack overhead!
      const cos = Math.cos(rot) * scale * dpr;
      const sin = Math.sin(rot) * scale * dpr;
      ctx.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillText(p.text, 0, 0);
    }
  }

  // Restore clean DPR transform for subsequent layers
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
}

let reusableSpotCanvas: HTMLCanvasElement | null = null;

function drawFeatheredColorSpotlight(
  ctx: CanvasRenderingContext2D,
  layers: MaskedPortraitLayers,
  drawX: number,
  drawY: number,
  drawW: number,
  drawH: number,
  spotX: number,
  spotY: number,
  spotRadiusNorm: number,
  spotAlpha: number
): void {
  const sx = drawX + spotX * drawW;
  const sy = drawY + spotY * drawH;
  const sr = spotRadiusNorm * drawW;
  const size = Math.min(1024, Math.max(96, Math.ceil(sr * 2.1)));

  if (!reusableSpotCanvas) {
    reusableSpotCanvas = document.createElement('canvas');
  }
  if (
    reusableSpotCanvas.width !== size ||
    reusableSpotCanvas.height !== size
  ) {
    reusableSpotCanvas.width = size;
    reusableSpotCanvas.height = size;
  }

  const sctx = reusableSpotCanvas.getContext('2d');
  if (!sctx) return;

  sctx.clearRect(0, 0, size, size);
  const half = size * 0.5;
  const scaleX = layers.width / drawW;
  const scaleY = layers.height / drawH;

  // Compute safe overlapping source region inside layers.colorCanvas
  const idealSrcX = spotX * layers.width - half * scaleX;
  const idealSrcY = spotY * layers.height - half * scaleY;
  const idealSrcW = size * scaleX;
  const idealSrcH = size * scaleY;

  const srcX = Math.max(0, idealSrcX);
  const srcY = Math.max(0, idealSrcY);
  const srcRight = Math.min(layers.width, idealSrcX + idealSrcW);
  const srcBottom = Math.min(layers.height, idealSrcY + idealSrcH);
  const srcW = srcRight - srcX;
  const srcH = srcBottom - srcY;

  if (srcW <= 1 || srcH <= 1) return;

  const dstX = (srcX - idealSrcX) / scaleX;
  const dstY = (srcY - idealSrcY) / scaleY;
  const dstW = srcW / scaleX;
  const dstH = srcH / scaleY;

  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(
    layers.colorCanvas,
    srcX,
    srcY,
    srcW,
    srcH,
    dstX,
    dstY,
    dstW,
    dstH
  );

  // Feather edges smoothly with radial destination-in gradient
  sctx.globalCompositeOperation = 'destination-in';
  const grad = sctx.createRadialGradient(half, half, sr * 0.12, half, half, sr);
  grad.addColorStop(0, `rgba(255, 255, 255, ${spotAlpha.toFixed(3)})`);
  grad.addColorStop(0.45, `rgba(255, 255, 255, ${(spotAlpha * 0.86).toFixed(3)})`);
  grad.addColorStop(0.76, `rgba(255, 255, 255, ${(spotAlpha * 0.34).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, size, size);

  ctx.drawImage(reusableSpotCanvas, sx - half, sy - half);
}

/**
 * Draws the portrait frame with camera zoom/pan and optional feathered color spotlight
 * blooming cleanly through the micro-text (exact signature look of the video).
 */
export function renderPortraitWithSpotlight(
  ctx: CanvasRenderingContext2D,
  layers: MaskedPortraitLayers,
  viewW: number,
  viewH: number,
  cameraX: number, // normalized portrait focus X
  cameraY: number, // normalized portrait focus Y
  zoom: number,
  spotX: number, // normalized portrait spotlight center X
  spotY: number, // normalized portrait spotlight center Y
  spotRadiusNorm: number, // relative to portrait width
  spotAlpha: number,
  colorMode: ColorRevealMode,
  portraitOpacity: number
): void {
  if (portraitOpacity <= 0.005) return;

  const imgAspect = layers.width / layers.height;
  // Base fit covers generously with clean dark margins at zoom = 1
  const padX = Math.max(0, viewW * 0.02);
  const padY = Math.max(0, viewH * 0.02);
  const availW = viewW - padX * 2;
  const availH = viewH - padY * 2;

  let baseW = availW;
  let baseH = baseW / imgAspect;
  if (baseH > availH) {
    baseH = availH;
    baseW = baseH * imgAspect;
  }

  // Slight overscan fill when zoomed in so edges stay rich edge-to-edge
  const drawW = baseW * zoom;
  const drawH = baseH * zoom;
  const drawX = viewW * 0.5 - cameraX * drawW;
  const drawY = viewH * 0.5 - cameraY * drawH;

  ctx.save();
  ctx.globalAlpha = portraitOpacity;

  if (colorMode === 'photo') {
    ctx.drawImage(layers.rawCanvas, drawX, drawY, drawW, drawH);
    ctx.restore();
    return;
  }

  if (colorMode === 'color') {
    ctx.drawImage(layers.colorCanvas, drawX, drawY, drawW, drawH);
    ctx.restore();
    return;
  }

  // Classic Video Look: Silver Monochrome micro-text portrait base
  ctx.drawImage(layers.monoCanvas, drawX, drawY, drawW, drawH);

  // Feathered glowing true-color spotlight bloom through the micro-text
  if (spotAlpha > 0.01 && spotRadiusNorm > 0.01) {
    drawFeatheredColorSpotlight(
      ctx,
      layers,
      drawX,
      drawY,
      drawW,
      drawH,
      spotX,
      spotY,
      spotRadiusNorm,
      spotAlpha
    );
  }

  ctx.restore();
}

export function exportCinematicPortraitPNG(
  layers: MaskedPortraitLayers,
  colorMode: ColorRevealMode,
  captionLead: string,
  captionAccent: string
): void {
  const isVertical = layers.height > layers.width;
  const outW = isVertical ? 1440 : 2400;
  const outH = isVertical ? 2360 : 1960;
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, outW, outH);

  const portW = isVertical ? 1224 : 2160;
  const portH = Math.round(portW * (layers.height / layers.width));
  const px = Math.round((outW - portW) / 2);
  const py = isVertical ? 76 : 90;

  if (colorMode === 'photo') {
    ctx.drawImage(layers.rawCanvas, px, py, portW, portH);
  } else if (colorMode === 'color') {
    ctx.drawImage(layers.colorCanvas, px, py, portW, portH);
  } else {
    // Classic video-style poster: silver micro-text + soft warm color spotlight over her eyes & face
    ctx.drawImage(layers.monoCanvas, px, py, portW, portH);

    const spotNx = isVertical ? 0.56 : 0.6;
    const spotNy = isVertical ? 0.34 : 0.38;
    const sx = px + spotNx * portW;
    const sy = py + spotNy * portH;
    const sr = (isVertical ? 0.38 : 0.28) * portW;
    const spotC = document.createElement('canvas');
    spotC.width = Math.round(sr * 2);
    spotC.height = Math.round(sr * 2);
    const sctx = spotC.getContext('2d');
    if (sctx) {
      const scaleX = layers.width / portW;
      const scaleY = layers.height / portH;
      const srcX = Math.max(0, spotNx * layers.width - sr * scaleX);
      const srcY = Math.max(0, spotNy * layers.height - sr * scaleY);
      const srcW = Math.min(layers.width - srcX, sr * 2 * scaleX);
      const srcH = Math.min(layers.height - srcY, sr * 2 * scaleY);
      const dstX = (srcX - (spotNx * layers.width - sr * scaleX)) / scaleX;
      const dstY = (srcY - (spotNy * layers.height - sr * scaleY)) / scaleY;
      sctx.drawImage(
        layers.colorCanvas,
        srcX,
        srcY,
        srcW,
        srcH,
        dstX,
        dstY,
        srcW / scaleX,
        srcH / scaleY
      );
      sctx.globalCompositeOperation = 'destination-in';
      const g = sctx.createRadialGradient(sr, sr, sr * 0.14, sr, sr, sr);
      g.addColorStop(0, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, spotC.width, spotC.height);
      ctx.drawImage(spotC, sx - sr, sy - sr);
    }
  }

  // Editorial caption underneath
  ctx.textBaseline = 'middle';
  ctx.font = `italic 500 ${isVertical ? 46 : 54}px "Cormorant Garamond", Georgia, serif`;
  const leadW = ctx.measureText(captionLead).width;
  const accentW = ctx.measureText(captionAccent).width;
  const startX = outW * 0.5 - (leadW + accentW) * 0.5;
  const cy = isVertical ? outH - 82 : outH - 110;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fbf8f6';
  ctx.fillText(captionLead, startX, cy);
  ctx.fillStyle = '#f29b9f';
  ctx.fillText(captionAccent, startX + leadW, cy);

  const link = document.createElement('a');
  link.download = 'mi-vida-love-letter-portrait.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export interface AmbientWhisper {
  text: string;
  baseX: number; // 0..1 across portrait width
  phase: number; // 0..1 cycle offset
  speed: number; // cycle speed
  swayAmp: number;
  swayFreq: number;
  size: number;
  color: string;
  maxAlpha: number;
}

const LIVING_SPARKS: { nx: number; ny: number; phase: number; speed: number }[] =
  Array.from({ length: 34 }, (_, i) => ({
    nx: 0.08 + seededRandom(i * 3.17 + 1.2) * 0.84,
    ny: 0.08 + seededRandom(i * 5.41 + 2.7) * 0.84,
    phase: seededRandom(i * 7.13 + 0.5) * Math.PI * 2,
    speed: 0.85 + seededRandom(i * 2.29 + 3.1) * 1.15,
  }));

export function buildAmbientWhispers(textMode: TextLayerMode): AmbientWhisper[] {
  const pool =
    textMode === 'languages'
      ? [
          'I love you',
          'mi vida',
          'Te amo',
          "Je t'aime",
          'Ti amo',
          'Ich liebe dich',
          '愛してる',
          '사랑해',
          'Seni seviyorum',
          'Mahal kita',
        ]
      : textMode === 'quotes'
        ? [
            'always you',
            'same moon',
            'mi vida',
            'I love you',
            'my home',
            'every mile',
            'only you',
            'counting days',
          ]
        : ['I love you', 'mi vida', 'i love you', 'Mi Vida', 'always you'];

  const colors = ['#fbf8f6', '#f29b9f', '#f7d06b', '#ffad8c'];

  return Array.from({ length: 24 }, (_, i) => ({
    text: pool[i % pool.length],
    baseX: 0.06 + seededRandom(i * 2.13 + 0.4) * 0.88,
    phase: seededRandom(i * 4.37 + 1.9),
    speed: 0.045 + seededRandom(i * 1.79 + 0.8) * 0.045,
    swayAmp: 0.018 + seededRandom(i * 6.11 + 2.3) * 0.024,
    swayFreq: 0.55 + seededRandom(i * 3.07 + 1.1) * 0.55,
    size: 11 + Math.round(seededRandom(i * 5.23 + 0.6) * 7),
    color: colors[i % colors.length],
    maxAlpha: 0.16 + seededRandom(i * 8.17 + 1.5) * 0.24,
  }));
}

/**
 * Renders subtle, hypnotic post-reel life across the typographic portrait:
 *  - Soft candlelit sheen sweeping diagonally over the micro-text
 *  - Faint warm twinkling ink highlights breathing slowly across the face
 *  - Delicate translucent love-letter whispers floating gently upward
 */
export function renderLivingTextAtmosphere(
  ctx: CanvasRenderingContext2D,
  whispers: AmbientWhisper[],
  ambientTime: number,
  fadeIn: number,
  dpr: number,
  portDrawX: number,
  portDrawY: number,
  portDrawW: number,
  portDrawH: number,
  textMode: TextLayerMode = 'mivida'
): void {
  if (fadeIn <= 0.005) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(portDrawX, portDrawY, portDrawW, portDrawH);
  ctx.clip();

  ctx.globalCompositeOperation = 'lighter';

  if (textMode === 'languages') {
    // Horizontal silk-wave sheen sweeping cleanly left -> right across the languages portrait
    const sweepProgress = (ambientTime * 0.16) % 1.45;
    const sweepPos = -0.22 + sweepProgress;
    const x0 = portDrawX + (sweepPos - 0.16) * portDrawW;
    const x1 = portDrawX + (sweepPos + 0.16) * portDrawW;
    const shimmer = ctx.createLinearGradient(x0, portDrawY, x1, portDrawY);
    shimmer.addColorStop(0, 'rgba(203, 176, 248, 0)');
    shimmer.addColorStop(0.45, `rgba(203, 176, 248, ${(0.08 * fadeIn).toFixed(3)})`);
    shimmer.addColorStop(0.55, `rgba(247, 208, 107, ${(0.095 * fadeIn).toFixed(3)})`);
    shimmer.addColorStop(1, 'rgba(247, 208, 107, 0)');
    ctx.fillStyle = shimmer;
    ctx.fillRect(portDrawX, portDrawY, portDrawW, portDrawH);
  } else if (textMode === 'quotes') {
    // Soft radial candlelit heartbeat halo pulsing outward from her face
    const pulse = (ambientTime * 0.24) % 1;
    const radius = Math.max(portDrawW, portDrawH) * (0.08 + pulse * 0.68);
    const haloAlpha = Math.sin(pulse * Math.PI) * 0.12 * fadeIn;
    const cx = portDrawX + portDrawW * 0.6;
    const cy = portDrawY + portDrawH * 0.42;
    const halo = ctx.createRadialGradient(cx, cy, Math.max(0, radius * 0.55), cx, cy, radius);
    halo.addColorStop(0, 'rgba(242, 155, 159, 0)');
    halo.addColorStop(0.7, `rgba(242, 155, 159, ${haloAlpha.toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255, 224, 196, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(portDrawX, portDrawY, portDrawW, portDrawH);
  } else {
    // Mi Vida classic: soft diagonal warm light-wave
    const sweepProgress = (ambientTime * 0.14) % 1.45;
    const sweepPos = -0.25 + sweepProgress;
    const bandX0 = portDrawX + (sweepPos - 0.18) * portDrawW;
    const bandX1 = portDrawX + (sweepPos + 0.18) * portDrawW;
    const bandY0 = portDrawY + (sweepPos - 0.18) * portDrawH;
    const bandY1 = portDrawY + (sweepPos + 0.18) * portDrawH;
    const shimmer = ctx.createLinearGradient(bandX0, bandY0, bandX1, bandY1);
    shimmer.addColorStop(0, 'rgba(255, 240, 232, 0)');
    shimmer.addColorStop(
      0.45,
      `rgba(242, 155, 159, ${(0.075 * fadeIn).toFixed(3)})`
    );
    shimmer.addColorStop(
      0.55,
      `rgba(255, 245, 238, ${(0.09 * fadeIn).toFixed(3)})`
    );
    shimmer.addColorStop(1, 'rgba(255, 240, 232, 0)');
    ctx.fillStyle = shimmer;
    ctx.fillRect(portDrawX, portDrawY, portDrawW, portDrawH);
  }

  // 2. Subtle breathing ink glints scattered delicately across the portrait
  for (let i = 0; i < LIVING_SPARKS.length; i += 1) {
    const s = LIVING_SPARKS[i];
    const pulse = 0.5 + 0.5 * Math.sin(ambientTime * s.speed + s.phase);
    const a = pulse * pulse * pulse * 0.28 * fadeIn;
    if (a < 0.015) continue;

    const sx = portDrawX + s.nx * portDrawW;
    const sy =
      portDrawY +
      (s.ny + Math.sin(ambientTime * 0.4 + s.phase) * 0.008) * portDrawH;
    const r = 10 + pulse * 18;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    const sparkColor =
      textMode === 'languages'
        ? i % 2 === 0
          ? `rgba(247, 208, 107, ${a.toFixed(3)})`
          : `rgba(203, 176, 248, ${(a * 0.92).toFixed(3)})`
        : textMode === 'quotes'
          ? i % 2 === 0
            ? `rgba(255, 224, 210, ${a.toFixed(3)})`
            : `rgba(242, 143, 163, ${(a * 0.95).toFixed(3)})`
          : i % 2 === 0
            ? `rgba(255, 242, 234, ${a.toFixed(3)})`
            : `rgba(242, 155, 159, ${(a * 0.9).toFixed(3)})`;
    g.addColorStop(0, sparkColor);
    g.addColorStop(1, 'rgba(255, 240, 232, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.restore();

  // 3. Living love-letter whispers moving in each mode's unique direction (single GPU font cache!)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const basePx = 18;
  ctx.font = `italic 500 ${basePx}px "Cormorant Garamond", Georgia, serif`;

  for (let i = 0; i < whispers.length; i += 1) {
    const w = whispers[i];
    const life = (w.phase + ambientTime * w.speed) % 1;
    // Soft bell fade in/out so words appear and dissolve silently like mist
    const env = Math.sin(life * Math.PI);
    const alpha = env * env * w.maxAlpha * fadeIn;
    if (alpha < 0.012) continue;

    let x: number;
    let y: number;

    if (textMode === 'languages') {
      // Gentle falling multilingual rain whispers
      const sway = Math.sin(ambientTime * w.swayFreq + i * 1.1) * w.swayAmp * 0.85;
      x = portDrawX + (w.baseX + sway) * portDrawW;
      y = portDrawY + (0.04 + life * 0.92) * portDrawH;
    } else if (textMode === 'quotes') {
      // Poetic horizontal love-lines drifting softly left↔right across the page
      const goRight = i % 2 === 0;
      const laneY = 0.08 + ((i * 0.173) % 0.82);
      const bob = Math.sin(ambientTime * w.swayFreq + i * 1.7) * 0.016;
      const nx = goRight ? 0.04 + life * 0.92 : 0.96 - life * 0.92;
      x = portDrawX + nx * portDrawW;
      y = portDrawY + (laneY + bob) * portDrawH;
    } else {
      // Mi Vida classic: warm whispers floating gently upward
      const sway = Math.sin(ambientTime * w.swayFreq + i * 1.3) * w.swayAmp;
      x = portDrawX + (w.baseX + sway) * portDrawW;
      y = portDrawY + (0.94 - life * 0.88) * portDrawH;
    }

    const scale = w.size / basePx;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, x * dpr, y * dpr);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = w.color;
    ctx.fillText(w.text, 0, 0);
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
}

interface FloatingHeartConfig {
  baseX: number; // viewport normalized X (kept mostly toward airy sides)
  phase: number; // 0..1 cycle offset
  speed: number; // slow upward float speed
  size: number; // radius-like half-width in CSS px
  swayAmp: number;
  swayFreq: number;
  pulseFreq: number;
  tilt: number;
  maxAlpha: number;
  color: string;
}

// Intentionally sparse (only 10 delicate hearts) framing the photo without covering her face
const PHOTO_HEARTS: FloatingHeartConfig[] = [
  { baseX: 0.08, phase: 0.08, speed: 0.055, size: 13, swayAmp: 0.022, swayFreq: 0.9, pulseFreq: 2.1, tilt: -0.18, maxAlpha: 0.62, color: '#f29b9f' },
  { baseX: 0.16, phase: 0.56, speed: 0.048, size: 18, swayAmp: 0.026, swayFreq: 0.72, pulseFreq: 1.8, tilt: 0.14, maxAlpha: 0.52, color: '#ffad96' },
  { baseX: 0.24, phase: 0.31, speed: 0.062, size: 11, swayAmp: 0.018, swayFreq: 1.15, pulseFreq: 2.4, tilt: -0.12, maxAlpha: 0.58, color: '#fbf8f6' },
  { baseX: 0.12, phase: 0.82, speed: 0.044, size: 15, swayAmp: 0.024, swayFreq: 0.84, pulseFreq: 1.9, tilt: 0.2, maxAlpha: 0.48, color: '#f7c2c5' },
  { baseX: 0.29, phase: 0.68, speed: 0.052, size: 10, swayAmp: 0.015, swayFreq: 1.05, pulseFreq: 2.3, tilt: -0.09, maxAlpha: 0.44, color: '#f28fa3' },
  { baseX: 0.72, phase: 0.21, speed: 0.05, size: 11, swayAmp: 0.016, swayFreq: 0.98, pulseFreq: 2.2, tilt: 0.11, maxAlpha: 0.46, color: '#f7c2c5' },
  { baseX: 0.8, phase: 0.44, speed: 0.058, size: 16, swayAmp: 0.025, swayFreq: 0.78, pulseFreq: 1.95, tilt: -0.16, maxAlpha: 0.56, color: '#f29b9f' },
  { baseX: 0.88, phase: 0.75, speed: 0.046, size: 19, swayAmp: 0.024, swayFreq: 0.68, pulseFreq: 1.75, tilt: 0.17, maxAlpha: 0.5, color: '#ffad96' },
  { baseX: 0.93, phase: 0.12, speed: 0.06, size: 12, swayAmp: 0.018, swayFreq: 1.12, pulseFreq: 2.35, tilt: -0.14, maxAlpha: 0.58, color: '#fbf8f6' },
  { baseX: 0.84, phase: 0.92, speed: 0.049, size: 13, swayAmp: 0.02, swayFreq: 0.88, pulseFreq: 2.05, tilt: 0.1, maxAlpha: 0.54, color: '#f28fa3' },
];

function traceHeartPath(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.36);
  ctx.bezierCurveTo(0, -r * 0.18, -r * 0.96, -r * 0.18, -r * 0.96, r * 0.36);
  ctx.bezierCurveTo(-r * 0.96, r * 0.84, -r * 0.3, r * 1.14, 0, r * 1.44);
  ctx.bezierCurveTo(r * 0.3, r * 1.14, r * 0.96, r * 0.84, r * 0.96, r * 0.36);
  ctx.bezierCurveTo(r * 0.96, -r * 0.18, 0, -r * 0.18, 0, r * 0.36);
  ctx.closePath();
}

/**
 * Renders a few delicate, glowing animated hearts softly floating around the photo.
 */
export function renderPhotoHearts(
  ctx: CanvasRenderingContext2D,
  time: number,
  fade: number,
  viewW: number,
  viewH: number
): void {
  if (fade <= 0.01) return;

  ctx.save();
  for (let i = 0; i < PHOTO_HEARTS.length; i += 1) {
    const h = PHOTO_HEARTS[i];
    const life = (h.phase + time * h.speed) % 1;
    // Soft bell envelope so hearts appear and dissolve effortlessly
    const env = Math.sin(life * Math.PI);
    const alpha = env * env * h.maxAlpha * fade;
    if (alpha < 0.015) continue;

    const sway = Math.sin(time * h.swayFreq + i * 1.7) * h.swayAmp;
    const x = (h.baseX + sway) * viewW;
    const y = (0.94 - life * 0.86) * viewH;
    const beat = 1 + Math.sin(time * h.pulseFreq + i * 2.1) * 0.08;
    const r = h.size * beat;
    const rot = h.tilt + Math.sin(time * h.swayFreq * 0.85 + i) * 0.12;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Subtle warm radial glow behind each heart
    const glowR = r * 2.4;
    const glow = ctx.createRadialGradient(0, r * 0.55, 0, 0, r * 0.55, glowR);
    glow.addColorStop(0, h.color);
    glow.addColorStop(1, 'rgba(242, 155, 159, 0)');
    ctx.globalAlpha = alpha * 0.28;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, r * 0.55, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Soft translucent heart fill + delicate luminous edge
    traceHeartPath(ctx, r);
    ctx.globalAlpha = alpha * 0.72;
    ctx.fillStyle = h.color;
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(255, 248, 246, 0.75)';
    ctx.stroke();

    ctx.restore();
  }
  ctx.restore();
}


