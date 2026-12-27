import { ArrayBufferTarget as Mp4Target, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmTarget, Muxer as WebmMuxer } from 'webm-muxer';
import {
  buildMaskedPortraitLayers,
  buildSwirlParticles,
  renderPhotoHearts,
  renderPortraitWithSpotlight,
  renderSwirlIntro,
} from './cinematicPortraitEngine';
import {
  STORY_FOCUS_BY_TEXT_MODE,
  STORY_SCENES,
  SWIRL_INTRO_DURATION,
  TOTAL_STORY_DURATION,
  type ColorRevealMode,
  type TextLayerMode,
} from './loveContent';

export interface ExportFullReelOptions {
  img: HTMLImageElement;
  textMode: TextLayerMode;
  colorMode: ColorRevealMode;
  audioSrc: string;
  isCustomImage: boolean;
  filenameBase: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function roundEven(n: number): number {
  const v = Math.max(2, Math.round(n));
  return v % 2 === 0 ? v : v - 1;
}

function drawExportOverlays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lead: string,
  accent: string,
  captionOpacity: number,
  signatureOpacity: number
): void {
  const scale = Math.min(w, h) / 720;

  const scrimAlpha = Math.max(signatureOpacity, captionOpacity);
  if (scrimAlpha > 0.01) {
    const scrimH = Math.round(h * 0.28);
    const grad = ctx.createLinearGradient(0, h - scrimH, 0, h);
    grad.addColorStop(0, 'rgba(5, 5, 5, 0)');
    grad.addColorStop(0.55, `rgba(5, 5, 5, ${(0.48 * scrimAlpha).toFixed(3)})`);
    grad.addColorStop(1, `rgba(5, 5, 5, ${(0.88 * scrimAlpha).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - scrimH, w, scrimH);
  }

  // Stylish "Your Person: 卩sч匚hoti匚" signature (fades in at 5s)
  if (signatureOpacity > 0.01) {
    const sigY = h - Math.round(h * 0.145);
    const labelText = 'Your Person: ';
    const nameText = '卩sч匚hoti匚';

    ctx.save();
    ctx.globalAlpha = signatureOpacity;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const labelPx = Math.round(Math.max(16, 22 * scale));
    const namePx = Math.round(Math.max(14, 18 * scale));

    ctx.font = `italic 500 ${labelPx}px "Cormorant Garamond", Georgia, serif`;
    const labelW = ctx.measureText(labelText).width;
    ctx.font = `600 ${namePx}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const nameW = ctx.measureText(nameText).width;

    const totalW = labelW + nameW;
    const startX = (w - totalW) * 0.5;
    const lineLen = Math.round(Math.max(26, 48 * scale));
    const lineGap = Math.round(Math.max(10, 14 * scale));

    const leftGrad = ctx.createLinearGradient(
      startX - lineGap - lineLen,
      sigY,
      startX - lineGap,
      sigY
    );
    leftGrad.addColorStop(0, 'rgba(242, 155, 159, 0)');
    leftGrad.addColorStop(1, 'rgba(242, 155, 159, 0.72)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(startX - lineGap - lineLen, sigY - 0.5, lineLen, 1.5);

    const rightStart = startX + totalW + lineGap;
    const rightGrad = ctx.createLinearGradient(
      rightStart,
      sigY,
      rightStart + lineLen,
      sigY
    );
    rightGrad.addColorStop(0, 'rgba(242, 155, 159, 0.72)');
    rightGrad.addColorStop(1, 'rgba(242, 155, 159, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(rightStart, sigY - 0.5, lineLen, 1.5);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
    ctx.shadowBlur = 12;
    ctx.font = `italic 500 ${labelPx}px "Cormorant Garamond", Georgia, serif`;
    ctx.fillStyle = 'rgba(251, 248, 246, 0.94)';
    ctx.fillText(labelText, startX, sigY);

    ctx.shadowColor = 'rgba(242, 155, 159, 0.75)';
    ctx.shadowBlur = 14;
    ctx.font = `600 ${namePx}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#f6b89e';
    ctx.fillText(nameText, startX + labelW, sigY);

    ctx.restore();
  }

  // Floating italic caption quote (fades in at 3s)
  if (captionOpacity > 0.01 && (lead || accent)) {
    const capY = h - Math.round(h * 0.082);
    const maxW = w * 0.88;
    let fontPx = Math.round(Math.max(20, Math.min(44, 38 * scale)));

    ctx.save();
    ctx.globalAlpha = captionOpacity;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    ctx.font = `italic 500 ${fontPx}px "Cormorant Garamond", Georgia, serif`;
    let leadW = ctx.measureText(lead).width;
    let accentW = ctx.measureText(accent).width;

    if (leadW + accentW > maxW && leadW + accentW > 0) {
      const ratio = maxW / (leadW + accentW);
      fontPx = Math.max(15, Math.floor(fontPx * ratio));
      ctx.font = `italic 500 ${fontPx}px "Cormorant Garamond", Georgia, serif`;
      leadW = ctx.measureText(lead).width;
      accentW = ctx.measureText(accent).width;
    }

    const startX = (w - (leadW + accentW)) * 0.5;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.94)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fbf8f6';
    ctx.fillText(lead, startX, capY);
    ctx.fillStyle = '#f29b9f';
    ctx.fillText(accent, startX + leadW, capY);

    ctx.restore();
  }
}

interface SelectedEncoderConfig {
  container: 'mp4' | 'webm';
  videoCodec: string;
  muxerVideoCodec: 'avc' | 'V_VP9' | 'V_VP8';
  audioCodec: string | null;
  muxerAudioCodec: 'aac' | 'A_OPUS' | null;
}

async function pickOfflineEncoderConfig(
  width: number,
  height: number,
  fps: number,
  sampleRate: number
): Promise<SelectedEncoderConfig> {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('Offline video export is not supported in this browser.');
  }

  // Prefer universal MP4 (H.264 + AAC) first
  const h264Candidates = ['avc1.640028', 'avc1.4d002a', 'avc1.42001f'];
  let chosenAvc: string | null = null;
  for (const codec of h264Candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: 4_500_000,
        framerate: fps,
      });
      if (support.supported) {
        chosenAvc = codec;
        break;
      }
    } catch {
      // Try next candidate
    }
  }

  if (chosenAvc) {
    let aacSupported = false;
    if (typeof AudioEncoder !== 'undefined') {
      try {
        const aacCheck = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          sampleRate,
          numberOfChannels: 2,
          bitrate: 128_000,
        });
        aacSupported = Boolean(aacCheck.supported);
      } catch {
        aacSupported = false;
      }
    }
    if (aacSupported) {
      return {
        container: 'mp4',
        videoCodec: chosenAvc,
        muxerVideoCodec: 'avc',
        audioCodec: 'mp4a.40.2',
        muxerAudioCodec: 'aac',
      };
    }
  }

  // Fallback to WebM (VP9/VP8 + Opus) for browsers without AAC encoding (e.g. Firefox)
  const webmVideoCandidates: { codec: string; mux: 'V_VP9' | 'V_VP8' }[] = [
    { codec: 'vp09.00.10.08', mux: 'V_VP9' },
    { codec: 'vp8', mux: 'V_VP8' },
  ];
  for (const cand of webmVideoCandidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: cand.codec,
        width,
        height,
        bitrate: 4_200_000,
        framerate: fps,
      });
      if (support.supported) {
        let opusSupported = false;
        if (typeof AudioEncoder !== 'undefined') {
          try {
            const opusCheck = await AudioEncoder.isConfigSupported({
              codec: 'opus',
              sampleRate,
              numberOfChannels: 2,
              bitrate: 128_000,
            });
            opusSupported = Boolean(opusCheck.supported);
          } catch {
            opusSupported = false;
          }
        }
        return {
          container: 'webm',
          videoCodec: cand.codec,
          muxerVideoCodec: cand.mux,
          audioCodec: opusSupported ? 'opus' : null,
          muxerAudioCodec: opusSupported ? 'A_OPUS' : null,
        };
      }
    } catch {
      // Try next candidate
    }
  }

  // Last resort: H.264 video-only MP4 if AAC wasn't available
  if (chosenAvc) {
    return {
      container: 'mp4',
      videoCodec: chosenAvc,
      muxerVideoCodec: 'avc',
      audioCodec: null,
      muxerAudioCodec: null,
    };
  }

  throw new Error('No supported video encoder found in this browser.');
}

async function renderLoopedAudioBuffer(
  audioSrc: string,
  durationSec: number,
  sampleRate: number
): Promise<AudioBuffer> {
  const resp = await fetch(audioSrc);
  if (!resp.ok) {
    throw new Error(`Unable to load soundtrack (${resp.status}).`);
  }
  const arrayBuffer = await resp.arrayBuffer();

  const totalSamples = Math.ceil(durationSec * sampleRate);
  const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);
  const decoded = await offlineCtx.decodeAudioData(arrayBuffer);

  const src = offlineCtx.createBufferSource();
  src.buffer = decoded;
  src.loop = true;

  const gain = offlineCtx.createGain();
  gain.gain.setValueAtTime(0.75, 0);
  // Gentle cinematic fade-out over the last 0.8s of the exported reel
  gain.gain.setValueAtTime(0.75, Math.max(0, durationSec - 0.85));
  gain.gain.linearRampToValueAtTime(0.0, durationSec);

  src.connect(gain);
  gain.connect(offlineCtx.destination);
  src.start(0);

  return offlineCtx.startRendering();
}

/**
 * Renders the ENTIRE 29.1s reel offline frame-by-frame (zero live screen recording)
 * with quotes, "Your Person: 卩sч匚hoti匚", and looped soundtrack into an MP4/WebM file.
 */
export async function exportFullReelVideo(
  options: ExportFullReelOptions
): Promise<{ filename: string; container: 'mp4' | 'webm' }> {
  const {
    img,
    textMode,
    colorMode,
    audioSrc,
    isCustomImage,
    filenameBase,
    onProgress,
    signal,
  } = options;

  const fps = 30;
  const sampleRate = 48_000;
  const totalFrames = Math.ceil(TOTAL_STORY_DURATION * fps);
  const dt = 1 / fps;

  // Match the natural portrait aspect nicely at crisp HD even dimensions
  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const isVertical = natH > natW;
  const outW = isVertical ? 720 : 1280;
  const outH = roundEven(outW * (natH / natW));

  onProgress?.(2);

  const config = await pickOfflineEncoderConfig(outW, outH, fps, sampleRate);
  if (signal?.aborted) throw new Error('Export cancelled.');

  // Decode & prepare the exact 29.1s looped soundtrack offline
  let audioBuffer: AudioBuffer | null = null;
  if (config.audioCodec) {
    audioBuffer = await renderLoopedAudioBuffer(
      audioSrc,
      TOTAL_STORY_DURATION,
      sampleRate
    );
  }
  if (signal?.aborted) throw new Error('Export cancelled.');

  onProgress?.(10);

  // Build exact typographic portrait buffers & particles
  const layers = buildMaskedPortraitLayers(img, textMode);
  const swirlParticles = buildSwirlParticles(img, textMode);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to create offscreen video canvas.');
  }

  // Initialize muxer (MP4 or WebM)
  let mp4Target: Mp4Target | null = null;
  let mp4Muxer: Mp4Muxer<Mp4Target> | null = null;
  let webmTarget: WebmTarget | null = null;
  let webmMuxer: WebmMuxer<WebmTarget> | null = null;

  if (config.container === 'mp4') {
    mp4Target = new Mp4Target();
    mp4Muxer = new Mp4Muxer({
      target: mp4Target,
      video: {
        codec: 'avc',
        width: outW,
        height: outH,
      },
      audio:
        config.muxerAudioCodec === 'aac'
          ? {
              codec: 'aac',
              sampleRate,
              numberOfChannels: 2,
            }
          : undefined,
      fastStart: 'in-memory',
    });
  } else {
    webmTarget = new WebmTarget();
    webmMuxer = new WebmMuxer({
      target: webmTarget,
      video: {
        codec: config.muxerVideoCodec === 'V_VP8' ? 'V_VP8' : 'V_VP9',
        width: outW,
        height: outH,
        frameRate: fps,
      },
      audio:
        config.muxerAudioCodec === 'A_OPUS'
          ? {
              codec: 'A_OPUS',
              sampleRate,
              numberOfChannels: 2,
            }
          : undefined,
    });
  }

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
      else if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error('Video encoding error.');
    },
  });

  videoEncoder.configure({
    codec: config.videoCodec,
    width: outW,
    height: outH,
    bitrate: 4_500_000,
    framerate: fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (config.audioCodec && audioBuffer) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
        else if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        encodeError =
          err instanceof Error ? err : new Error('Audio encoding error.');
      },
    });
    audioEncoder.configure({
      codec: config.audioCodec,
      sampleRate,
      numberOfChannels: 2,
      bitrate: 128_000,
    });
  }

  // 1. Encode the complete soundtrack offline (takes < 0.3s!)
  if (audioEncoder && audioBuffer) {
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.getChannelData(1);
    const totalSamples = audioBuffer.length;
    const chunkSize = 1024;
    const interleaved = new Float32Array(chunkSize * 2);

    for (let offset = 0; offset < totalSamples; offset += chunkSize) {
      if (signal?.aborted) throw new Error('Export cancelled.');
      if (encodeError) throw encodeError;

      const count = Math.min(chunkSize, totalSamples - offset);
      const dataBuf =
        count === chunkSize ? interleaved : new Float32Array(count * 2);
      // f32-planar layout: channel 0 followed by channel 1
      dataBuf.set(ch0.subarray(offset, offset + count), 0);
      dataBuf.set(ch1.subarray(offset, offset + count), count);

      const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: timestampUs,
        data: dataBuf,
      });
      audioEncoder.encode(audioData);
      audioData.close();

      if (audioEncoder.encodeQueueSize > 32) {
        await new Promise((r) => window.setTimeout(r, 0));
      }
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress?.(16);

  // 2. Render every single reel frame offline at exact deterministic timestamps
  let camX = 0.5;
  let camY = 0.48;
  let camZoom = 1.0;
  let spotX = 0.62;
  let spotY = 0.32;
  let spotRadius = 0.22;
  let spotAlpha = 0;

  const isVerticalImg = layers.height > layers.width;
  const cursorSpotRadius = isVerticalImg ? 0.34 : 0.21;

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += 1) {
    if (signal?.aborted) {
      try {
        videoEncoder.close();
      } catch {
        // Ignore
      }
      throw new Error('Export cancelled.');
    }
    if (encodeError) throw encodeError;

    const t = frameIdx / fps;

    let desiredCamX = camX;
    let desiredCamY = camY;
    let desiredZoom = camZoom;
    let desiredSpotX = spotX;
    let desiredSpotY = spotY;
    let desiredSpotRadius = cursorSpotRadius;
    let desiredSpotAlpha = 0;
    let lead = '';
    let accent = '';
    let captionOpacity = 0;

    const sceneIdx = STORY_SCENES.findIndex(
      (s) => t >= s.startSec && t <= s.endSec
    );
    if (sceneIdx >= 0) {
      const scene = STORY_SCENES[sceneIdx];
      const sceneOverride = isCustomImage
        ? undefined
        : STORY_FOCUS_BY_TEXT_MODE[textMode]?.[scene.id];
      const sceneFocusX = sceneOverride?.focusX ?? scene.focusX;
      const sceneFocusY = sceneOverride?.focusY ?? scene.focusY;
      const sceneSpotRadius =
        sceneOverride?.spotlightRadius ?? scene.spotlightRadius;
      const sceneDur = scene.endSec - scene.startSec;
      const localT = clamp((t - scene.startSec) / sceneDur, 0, 1);

      const prevScene = sceneIdx > 0 ? STORY_SCENES[sceneIdx - 1] : null;
      const prevOverride =
        prevScene && !isCustomImage
          ? STORY_FOCUS_BY_TEXT_MODE[textMode]?.[prevScene.id]
          : undefined;
      const prevFocusX =
        prevOverride?.focusX ?? prevScene?.focusX ?? sceneFocusX;
      const prevFocusY =
        prevOverride?.focusY ?? prevScene?.focusY ?? sceneFocusY;
      const moveT = easeInOutCubic(clamp(localT / 0.42, 0, 1));
      const subtleDrift = Math.sin(localT * Math.PI) * 0.06;

      desiredCamX = prevScene
        ? lerp(prevFocusX, sceneFocusX, moveT)
        : sceneFocusX;
      desiredCamY = prevScene
        ? lerp(prevFocusY, sceneFocusY, moveT)
        : sceneFocusY;
      desiredZoom =
        (prevScene ? lerp(prevScene.zoom, scene.zoom, moveT) : scene.zoom) +
        subtleDrift;

      desiredSpotX = sceneFocusX;
      desiredSpotY = sceneFocusY;
      desiredSpotRadius = sceneSpotRadius;
      desiredSpotAlpha = scene.spotlightAlpha;

      const fadeIn = clamp(localT / 0.18, 0, 1);
      const fadeOut = clamp((1 - localT) / 0.18, 0, 1);
      lead = scene.lead;
      accent = scene.accent;
      captionOpacity = scene.showCaption ? Math.min(fadeIn, fadeOut) : 0;
    }

    // Match live stage damping
    const camLerp = Math.min(1, dt * 4.2);
    camX = lerp(camX, desiredCamX, camLerp);
    camY = lerp(camY, desiredCamY, camLerp);
    camZoom = lerp(camZoom, desiredZoom, camLerp);

    const spotLerp = Math.min(1, dt * 8.5);
    spotX = lerp(spotX, desiredSpotX, spotLerp);
    spotY = lerp(spotY, desiredSpotY, spotLerp);
    spotRadius = lerp(spotRadius, desiredSpotRadius, Math.min(1, dt * 4.5));
    spotAlpha = lerp(spotAlpha, desiredSpotAlpha, Math.min(1, dt * 5.0));

    const portraitOpacity = t < 2.6 ? 0 : clamp((t - 2.6) / 3.1, 0, 1);
    const revealZoomFactor =
      t < SWIRL_INTRO_DURATION
        ? lerp(1.06, 1.0, easeInOutCubic(clamp((t - 2.6) / 3.3, 0, 1)))
        : 1.0;
    const effectiveZoom = camZoom * revealZoomFactor;

    // Exact portrait rect inside output video canvas
    const imgAspect = layers.width / layers.height;
    const padX = Math.max(0, outW * 0.02);
    const padY = Math.max(0, outH * 0.02);
    let baseW = outW - padX * 2;
    let baseH = baseW / imgAspect;
    if (baseH > outH - padY * 2) {
      baseH = outH - padY * 2;
      baseW = baseH * imgAspect;
    }
    const portDrawW = baseW * effectiveZoom;
    const portDrawH = baseH * effectiveZoom;
    const portDrawX = outW * 0.5 - camX * portDrawW;
    const portDrawY = outH * 0.5 - camY * portDrawH;

    // Clear frame
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, outW, outH);

    renderPortraitWithSpotlight(
      ctx,
      layers,
      outW,
      outH,
      camX,
      camY,
      effectiveZoom,
      spotX,
      spotY,
      spotRadius,
      spotAlpha,
      colorMode,
      portraitOpacity
    );

    if (t < SWIRL_INTRO_DURATION) {
      renderSwirlIntro(
        ctx,
        swirlParticles,
        t,
        SWIRL_INTRO_DURATION,
        outW,
        outH,
        1,
        portDrawX,
        portDrawY,
        portDrawW,
        portDrawH,
        textMode
      );
    }

    if (colorMode === 'photo') {
      renderPhotoHearts(ctx, t, 1, outW, outH);
    }

    // Cinema edge vignette
    const vig = ctx.createRadialGradient(
      outW * 0.5,
      outH * 0.48,
      Math.min(outW, outH) * 0.25,
      outW * 0.5,
      outH * 0.5,
      Math.max(outW, outH) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, outW, outH);

    // Match the exact timed fade-ins: quotes at 3s, signature at 5s
    const quoteGate = clamp((t - 3.0) / 0.7, 0, 1);
    const sigGate = clamp((t - 5.0) / 0.7, 0, 1);
    drawExportOverlays(
      ctx,
      outW,
      outH,
      lead,
      accent,
      captionOpacity * quoteGate,
      sigGate
    );

    // Encode exact video frame
    const timestampUs = Math.round((frameIdx / fps) * 1_000_000);
    const frame = new VideoFrame(canvas, {
      timestamp: timestampUs,
      duration: Math.round((1 / fps) * 1_000_000),
    });
    videoEncoder.encode(frame, { keyFrame: frameIdx % (fps * 2) === 0 });
    frame.close();

    // Respect encoder backpressure & yield periodically so the page stays smooth
    if (videoEncoder.encodeQueueSize > 8 || frameIdx % 8 === 0) {
      await new Promise((r) => window.setTimeout(r, 0));
      const pct = Math.min(
        96,
        Math.round(16 + ((frameIdx + 1) / totalFrames) * 80)
      );
      onProgress?.(pct);
    }
  }

  await videoEncoder.flush();
  videoEncoder.close();

  if (encodeError) throw encodeError;

  onProgress?.(98);

  let buffer: ArrayBuffer;
  let mime: string;
  if (mp4Muxer && mp4Target) {
    mp4Muxer.finalize();
    buffer = mp4Target.buffer;
    mime = 'video/mp4';
  } else if (webmMuxer && webmTarget) {
    webmMuxer.finalize();
    buffer = webmTarget.buffer;
    mime = 'video/webm';
  } else {
    throw new Error('Video muxer failed to finalize.');
  }

  const filename = `${filenameBase}.${config.container}`;
  const blob = new Blob([buffer], { type: mime });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => URL.revokeObjectURL(url), 12_000);
  onProgress?.(100);

  return { filename, container: config.container };
}
