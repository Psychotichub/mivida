export interface VideoOverlayState {
  lead: string;
  accent: string;
  captionOpacity: number;
  signatureOpacity: number;
  elapsedSec: number;
}

export interface ReelRecorderOptions {
  sourceCanvas: HTMLCanvasElement;
  audioSrc: string;
  filenameBase: string;
  hearLiveAudio: boolean;
  getOverlayState: () => VideoOverlayState;
  onProgress?: (elapsedSec: number) => void;
  onComplete?: (info: { filename: string; ext: string }) => void;
  onError?: (message: string) => void;
}

export interface ReelRecorderHandle {
  stop: () => void;
  cancel: () => void;
}

function pickSupportedVideoMimeType(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm' };
  }

  const candidates: { mimeType: string; ext: string }[] = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];

  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    } catch {
      // Ignore invalid mime probe errors
    }
  }

  return { mimeType: '', ext: 'webm' };
}

function roundEven(n: number): number {
  const v = Math.max(2, Math.round(n));
  return v % 2 === 0 ? v : v - 1;
}

function drawCompositeOverlays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  overlay: VideoOverlayState
): void {
  const scale = Math.min(w, h) / 720;

  // Soft cinema scrim at the bottom when either signature or quote is visible
  const scrimAlpha = Math.max(overlay.signatureOpacity, overlay.captionOpacity);
  if (scrimAlpha > 0.01) {
    const scrimH = Math.round(h * 0.28);
    const grad = ctx.createLinearGradient(0, h - scrimH, 0, h);
    grad.addColorStop(0, 'rgba(5, 5, 5, 0)');
    grad.addColorStop(0.55, `rgba(5, 5, 5, ${(0.48 * scrimAlpha).toFixed(3)})`);
    grad.addColorStop(1, `rgba(5, 5, 5, ${(0.88 * scrimAlpha).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - scrimH, w, scrimH);
  }

  // Always-visible stylish signature ("Your Person: 卩sч匚hoti匚") once faded in
  if (overlay.signatureOpacity > 0.01) {
    const sigY = h - Math.round(h * 0.145);
    const labelText = 'Your Person: ';
    const nameText = '卩sч匚hoti匚';

    ctx.save();
    ctx.globalAlpha = overlay.signatureOpacity;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const labelPx = Math.round(Math.max(15, 20 * scale));
    const namePx = Math.round(Math.max(13, 17 * scale));

    ctx.font = `italic 500 ${labelPx}px "Cormorant Garamond", Georgia, serif`;
    const labelW = ctx.measureText(labelText).width;
    ctx.font = `600 ${namePx}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const nameW = ctx.measureText(nameText).width;

    const totalW = labelW + nameW;
    const startX = (w - totalW) * 0.5;
    const lineLen = Math.round(Math.max(24, 44 * scale));
    const lineGap = Math.round(Math.max(10, 14 * scale));

    // Rose-gold flanking hairlines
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

  // Floating italic quote underneath signature
  if (overlay.captionOpacity > 0.01 && (overlay.lead || overlay.accent)) {
    const capY = h - Math.round(h * 0.082);
    const maxW = w * 0.88;
    let fontPx = Math.round(Math.max(20, Math.min(44, 38 * scale)));

    ctx.save();
    ctx.globalAlpha = overlay.captionOpacity;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    ctx.font = `italic 500 ${fontPx}px "Cormorant Garamond", Georgia, serif`;
    let leadW = ctx.measureText(overlay.lead).width;
    let accentW = ctx.measureText(overlay.accent).width;

    // Shrink gently if quote exceeds frame width
    if (leadW + accentW > maxW && leadW + accentW > 0) {
      const ratio = maxW / (leadW + accentW);
      fontPx = Math.max(15, Math.floor(fontPx * ratio));
      ctx.font = `italic 500 ${fontPx}px "Cormorant Garamond", Georgia, serif`;
      leadW = ctx.measureText(overlay.lead).width;
      accentW = ctx.measureText(overlay.accent).width;
    }

    const startX = (w - (leadW + accentW)) * 0.5;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.94)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fbf8f6';
    ctx.fillText(overlay.lead, startX, capY);
    ctx.fillStyle = '#f29b9f';
    ctx.fillText(overlay.accent, startX + leadW, capY);

    ctx.restore();
  }
}

/**
 * Records the live portrait animation canvas (plus signature & quotes)
 * together with the active soundtrack into a downloadable MP4/WebM video.
 */
export async function startReelVideoRecording(
  options: ReelRecorderOptions
): Promise<ReelRecorderHandle> {
  const {
    sourceCanvas,
    audioSrc,
    filenameBase,
    hearLiveAudio,
    getOverlayState,
    onProgress,
    onComplete,
    onError,
  } = options;

  if (
    typeof MediaRecorder === 'undefined' ||
    typeof sourceCanvas.captureStream !== 'function'
  ) {
    throw new Error('Video recording is not supported in this browser.');
  }

  // Create & unlock AudioContext inside user gesture before any await
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtxCtor) {
    throw new Error('Audio recording is not supported in this browser.');
  }

  const audioCtx = new AudioCtxCtor();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  let audioBuffer: AudioBuffer | null = null;
  try {
    const resp = await fetch(audioSrc);
    if (!resp.ok) {
      throw new Error(`Unable to fetch soundtrack (${resp.status})`);
    }
    const raw = await resp.arrayBuffer();
    audioBuffer = await audioCtx.decodeAudioData(raw);
  } catch (err) {
    await audioCtx.close().catch(() => {});
    throw new Error(
      err instanceof Error
        ? err.message
        : 'Unable to prepare audio track for video export.'
    );
  }

  // Prepare crisp even-dimension composite canvas so H.264/MP4 encoders accept it cleanly
  const srcW = Math.max(320, sourceCanvas.width);
  const srcH = Math.max(320, sourceCanvas.height);
  const maxDim = 1280;
  const fitScale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const outW = roundEven(srcW * fitScale);
  const outH = roundEven(srcH * fitScale);

  const compCanvas = document.createElement('canvas');
  compCanvas.width = outW;
  compCanvas.height = outH;
  const compCtx = compCanvas.getContext('2d');
  if (!compCtx) {
    await audioCtx.close().catch(() => {});
    throw new Error('Unable to initialize video frame compositor.');
  }

  const drawFrame = () => {
    compCtx.fillStyle = '#050505';
    compCtx.fillRect(0, 0, outW, outH);
    compCtx.drawImage(sourceCanvas, 0, 0, outW, outH);
    drawCompositeOverlays(compCtx, outW, outH, getOverlayState());
  };

  drawFrame();

  // Mix audio track into MediaStream destination (and speakers if not muted)
  const audioDest = audioCtx.createMediaStreamDestination();
  const gainNode = audioCtx.createGain();
  gainNode.gain.value = 0.6;

  const sourceNode = audioCtx.createBufferSource();
  sourceNode.buffer = audioBuffer;
  sourceNode.loop = true;
  sourceNode.connect(gainNode);
  gainNode.connect(audioDest);
  if (hearLiveAudio) {
    gainNode.connect(audioCtx.destination);
  }

  const canvasStream = compCanvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickSupportedVideoMimeType();
  const recorderOptions: MediaRecorderOptions = {
    videoBitsPerSecond: 4_500_000,
    audioBitsPerSecond: 128_000,
  };
  if (mimeType) {
    recorderOptions.mimeType = mimeType;
  }

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(combinedStream, recorderOptions);
  } catch {
    await audioCtx.close().catch(() => {});
    throw new Error('Unable to start video encoder in this browser.');
  }

  const chunks: Blob[] = [];
  let rafId: number | null = null;
  let stopped = false;
  let cancelled = false;
  let lastReportedSec = -1;

  const cleanup = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    try {
      sourceNode.stop();
    } catch {
      // Already stopped
    }
    sourceNode.disconnect();
    gainNode.disconnect();
    canvasStream.getTracks().forEach((t) => t.stop());
    combinedStream.getTracks().forEach((t) => t.stop());
    audioCtx.close().catch(() => {});
  };

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.onerror = () => {
    cleanup();
    onError?.('Video recording failed. Please try again.');
  };

  recorder.onstop = () => {
    cleanup();
    if (cancelled || chunks.length === 0) return;

    const finalMime = recorder.mimeType || mimeType || `video/${ext}`;
    const finalExt = finalMime.toLowerCase().includes('mp4') ? 'mp4' : ext;
    const filename = `${filenameBase}.${finalExt}`;
    const blob = new Blob(chunks, { type: finalMime });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => URL.revokeObjectURL(url), 12_000);
    onComplete?.({ filename, ext: finalExt });
  };

  const pump = () => {
    if (stopped) return;
    drawFrame();
    const elapsed = Math.floor(getOverlayState().elapsedSec);
    if (elapsed !== lastReportedSec) {
      lastReportedSec = elapsed;
      onProgress?.(elapsed);
    }
    rafId = window.requestAnimationFrame(pump);
  };

  sourceNode.start(0);
  recorder.start(250);
  rafId = window.requestAnimationFrame(pump);

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          cleanup();
        }
      } else {
        cleanup();
      }
    },
    cancel: () => {
      cancelled = true;
      stopped = true;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          cleanup();
        }
      } else {
        cleanup();
      }
    },
  };
}
