import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  buildAmbientWhispers,
  buildMaskedPortraitLayers,
  buildSwirlParticles,
  exportCinematicPortraitPNG,
  renderLivingTextAtmosphere,
  renderPhotoHearts,
  renderPortraitWithSpotlight,
  renderSwirlIntro,
  type AmbientWhisper,
  type MaskedPortraitLayers,
  type SwirlPhraseParticle,
} from '../cinematicPortraitEngine';
import {
  PORTRAIT_BY_TEXT_MODE,
  STORY_FOCUS_BY_TEXT_MODE,
  STORY_SCENES,
  SWIRL_INTRO_DURATION,
  TOTAL_STORY_DURATION,
  type ColorRevealMode,
  type TextLayerMode,
} from '../loveContent';

export interface CinematicPortraitHandle {
  replay: () => void;
  exportImage: (lead: string, accent: string) => void;
  resetView: () => void;
  loadCustomImage: (src: string) => void;
  getExportSource: () => { img: HTMLImageElement; isCustom: boolean } | null;
}

export interface ActiveCaption {
  lead: string;
  accent: string;
  opacity: number;
  inStory: boolean;
}

interface CinematicPortraitStageProps {
  textMode: TextLayerMode;
  colorMode: ColorRevealMode;
  isPlaying: boolean;
  onStoryStateChange?: (state: {
    playing: boolean;
    progress: number;
    caption: ActiveCaption;
  }) => void;
  onStoryComplete?: () => void;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export const CinematicPortraitStage = forwardRef<
  CinematicPortraitHandle,
  CinematicPortraitStageProps
>(function CinematicPortraitStage(
  { textMode, colorMode, isPlaying, onStoryStateChange, onStoryComplete },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const imageCacheRef = useRef<Partial<Record<TextLayerMode, HTMLImageElement>>>(
    {}
  );
  const hasInitialStartRef = useRef<boolean>(false);
  const customImageActiveRef = useRef<boolean>(false);
  const layersRef = useRef<MaskedPortraitLayers | null>(null);
  const swirlRef = useRef<SwirlPhraseParticle[]>([]);
  const whispersRef = useRef<AmbientWhisper[]>(buildAmbientWhispers(textMode));
  const postReelTimeRef = useRef<number>(0);
  const ambientClockRef = useRef<number>(0);
  const photoHeartsFadeRef = useRef<number>(0);
  const viewSizeRef = useRef<{ w: number; h: number; dpr: number }>({
    w: 1280,
    h: 720,
    dpr: 1,
  });

  // Playback refs
  const isPlayingRef = useRef<boolean>(isPlaying);
  const storyTimeRef = useRef<number>(0);
  const storyFinishedRef = useRef<boolean>(false);
  const lastFrameRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastUiReportRef = useRef<number>(0);

  // Latest props
  const colorModeRef = useRef<ColorRevealMode>(colorMode);
  const textModeRef = useRef<TextLayerMode>(textMode);

  // Interactive camera & pointer spotlight state
  const camRef = useRef<{ x: number; y: number; zoom: number }>({
    x: 0.5,
    y: 0.48,
    zoom: 1.0,
  });
  const targetCamRef = useRef<{ x: number; y: number; zoom: number }>({
    x: 0.5,
    y: 0.48,
    zoom: 1.0,
  });
  const spotRef = useRef<{
    x: number;
    y: number;
    radius: number;
    alpha: number;
  }>({
    x: 0.62,
    y: 0.32,
    radius: 0.22,
    alpha: 0,
  });
  const pointerRef = useRef<{
    inside: boolean;
    normX: number;
    normY: number;
    dragging: boolean;
    lastClientX: number;
    lastClientY: number;
  }>({
    inside: false,
    normX: 0.62,
    normY: 0.32,
    dragging: false,
    lastClientX: 0,
    lastClientY: 0,
  });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchStateRef = useRef<{
    startDist: number;
    startZoom: number;
    lastMidX: number;
    lastMidY: number;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    colorModeRef.current = colorMode;
  }, [colorMode]);

  const resizeCanvas = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const w = Math.max(320, container.clientWidth);
    const h = Math.max(320, container.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    viewSizeRef.current = { w, h, dpr };
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }, []);

  const replay = useCallback(() => {
    swirlRef.current = buildSwirlParticles(imgRef.current, textModeRef.current);
    storyTimeRef.current = 0;
    postReelTimeRef.current = 0;
    storyFinishedRef.current = false;
    camRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
    targetCamRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
    spotRef.current.alpha = 0;
    lastFrameRef.current = performance.now();
  }, []);

  const resetView = useCallback(() => {
    targetCamRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
  }, []);

  const activateLoadedImage = useCallback(
    (img: HTMLImageElement, checkCancelled?: () => boolean) => {
      imgRef.current = img;

      const startExperience = () => {
        if (checkCancelled?.()) return;
        layersRef.current = buildMaskedPortraitLayers(img, textModeRef.current);
        swirlRef.current = buildSwirlParticles(img, textModeRef.current);
        setLoadState('ready');
        storyTimeRef.current = 0;
        postReelTimeRef.current = 0;
        storyFinishedRef.current = false;
        camRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
        targetCamRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
        spotRef.current.alpha = 0;
        lastFrameRef.current = performance.now();
      };

      // Briefly wait for web fonts so we never rebuild heavy canvases mid-swirl!
      if (document.fonts && document.fonts.ready) {
        let started = false;
        const once = () => {
          if (started) return;
          started = true;
          startExperience();
        };
        const timer = window.setTimeout(once, 320);
        document.fonts.ready.then(() => {
          window.clearTimeout(timer);
          once();
        });
      } else {
        startExperience();
      }
    },
    []
  );

  // Rebuild masked micro-text layers, pixel-attached swirl & portrait image when textMode changes
  useEffect(() => {
    textModeRef.current = textMode;
    whispersRef.current = buildAmbientWhispers(textMode);
    customImageActiveRef.current = false;

    const cached = imageCacheRef.current[textMode];
    if (cached && cached.complete && cached.naturalWidth > 0) {
      if (!hasInitialStartRef.current) {
        hasInitialStartRef.current = true;
        activateLoadedImage(cached);
      } else {
        imgRef.current = cached;
        layersRef.current = buildMaskedPortraitLayers(cached, textMode);
        swirlRef.current = buildSwirlParticles(cached, textMode);
        storyTimeRef.current = 0;
        postReelTimeRef.current = 0;
        storyFinishedRef.current = false;
        camRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
        targetCamRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
        spotRef.current.alpha = 0;
        lastFrameRef.current = performance.now();
        setLoadState('ready');
      }
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      imageCacheRef.current[textMode] = img;
      if (cancelled || customImageActiveRef.current || textModeRef.current !== textMode) {
        return;
      }
      if (!hasInitialStartRef.current) {
        hasInitialStartRef.current = true;
        activateLoadedImage(img, () => cancelled);
      } else {
        imgRef.current = img;
        layersRef.current = buildMaskedPortraitLayers(img, textMode);
        swirlRef.current = buildSwirlParticles(img, textMode);
        storyTimeRef.current = 0;
        postReelTimeRef.current = 0;
        storyFinishedRef.current = false;
        camRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
        targetCamRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
        spotRef.current.alpha = 0;
        lastFrameRef.current = performance.now();
        setLoadState('ready');
      }
    };
    img.onerror = () => {
      if (!cancelled && !hasInitialStartRef.current) {
        setLoadState('error');
      }
    };
    img.src = PORTRAIT_BY_TEXT_MODE[textMode];

    return () => {
      cancelled = true;
    };
  }, [textMode, activateLoadedImage]);

  const loadCustomImage = useCallback(
    (src: string) => {
      customImageActiveRef.current = true;
      setLoadState('loading');
      const img = new Image();
      img.onload = () => {
        hasInitialStartRef.current = true;
        activateLoadedImage(img);
      };
      img.onerror = () => setLoadState('error');
      img.src = src;
    },
    [activateLoadedImage]
  );

  useImperativeHandle(
    ref,
    () => ({
      replay,
      resetView,
      loadCustomImage,
      getExportSource: () =>
        imgRef.current
          ? { img: imgRef.current, isCustom: customImageActiveRef.current }
          : null,
      exportImage: (lead: string, accent: string) => {
        if (!layersRef.current) return;
        exportCinematicPortraitPNG(
          layersRef.current,
          colorModeRef.current,
          lead,
          accent
        );
      },
    }),
    [replay, resetView, loadCustomImage]
  );

  // Size canvas on mount and preload all portrait images for instant button switching
  useEffect(() => {
    resizeCanvas();

    (Object.keys(PORTRAIT_BY_TEXT_MODE) as TextLayerMode[]).forEach((mode) => {
      if (imageCacheRef.current[mode]) return;
      const preload = new Image();
      preload.onload = () => {
        imageCacheRef.current[mode] = preload;
      };
      preload.src = PORTRAIT_BY_TEXT_MODE[mode];
    });
  }, [resizeCanvas]);

  useEffect(() => {
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  // Main 60fps cinematic reel + interactive spotlight loop
  useEffect(() => {
    const tick = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const layers = layersRef.current;
      const { w, h, dpr } = viewSizeRef.current;

      const rawDt =
        lastFrameRef.current > 0
          ? Math.min(0.034, Math.max(0.001, (now - lastFrameRef.current) / 1000))
          : 0.016;
      const dt = rawDt;
      lastFrameRef.current = now;

      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);

        // Deep obsidian cinema backdrop
        ctx.fillStyle = '#050505';
        ctx.fillRect(0, 0, w, h);

        if (layers) {
          const ptr = pointerRef.current;

          // Advance cinematic timeline when playing and not yet finished
          if (isPlayingRef.current && !storyFinishedRef.current) {
            storyTimeRef.current += dt;
            if (storyTimeRef.current >= TOTAL_STORY_DURATION) {
              storyTimeRef.current = TOTAL_STORY_DURATION;
              storyFinishedRef.current = true;
              postReelTimeRef.current = 0;
              onStoryComplete?.();
            }
          } else if (storyFinishedRef.current) {
            postReelTimeRef.current += dt;
          }

          const t = storyTimeRef.current;
          const postT = postReelTimeRef.current;
          const inStory = !storyFinishedRef.current && isPlayingRef.current;

          const isVerticalImg = layers.height > layers.width;
          const cursorSpotRadius = isVerticalImg ? 0.34 : 0.21;
          const ambientFade = storyFinishedRef.current
            ? clamp(postT / 1.8, 0, 1)
            : 0;

          let desiredCamX = targetCamRef.current.x;
          let desiredCamY = targetCamRef.current.y;
          let desiredZoom = targetCamRef.current.zoom;
          let desiredSpotX = ptr.normX;
          let desiredSpotY = ptr.normY;
          let desiredSpotRadius = cursorSpotRadius;
          let desiredSpotAlpha = ptr.inside ? 0.94 : 0.0;

          // After reel ends, gently drift a dreamy warm color spotlight across her face
          // whenever the pointer isn't hovering — makes the micro-text portrait breathe!
          if (storyFinishedRef.current && !ptr.inside && colorModeRef.current === 'spotlight') {
            const orbit = postT * 0.42;
            desiredSpotX = 0.54 + Math.sin(orbit) * 0.14;
            desiredSpotY = 0.38 + Math.sin(orbit * 2) * 0.11;
            desiredSpotRadius = isVerticalImg ? 0.3 : 0.23;
            desiredSpotAlpha = 0.58 * ambientFade;
          }
          let caption: ActiveCaption = {
            lead: '',
            accent: '',
            opacity: 0,
            inStory: false,
          };

          if (!storyFinishedRef.current && t < TOTAL_STORY_DURATION) {
            // Find active story scene
            const sceneIdx = STORY_SCENES.findIndex(
              (s) => t >= s.startSec && t <= s.endSec
            );

            if (sceneIdx >= 0) {
              const scene = STORY_SCENES[sceneIdx];
              const sceneOverride = customImageActiveRef.current
                ? undefined
                : STORY_FOCUS_BY_TEXT_MODE[textModeRef.current]?.[scene.id];
              const sceneFocusX = sceneOverride?.focusX ?? scene.focusX;
              const sceneFocusY = sceneOverride?.focusY ?? scene.focusY;
              const sceneSpotRadius =
                sceneOverride?.spotlightRadius ?? scene.spotlightRadius;
              const sceneDur = scene.endSec - scene.startSec;
              const localT = clamp((t - scene.startSec) / sceneDur, 0, 1);

              // Smooth glide from previous scene during first 38% of scene
              const prevScene = sceneIdx > 0 ? STORY_SCENES[sceneIdx - 1] : null;
              const prevOverride =
                prevScene && !customImageActiveRef.current
                  ? STORY_FOCUS_BY_TEXT_MODE[textModeRef.current]?.[prevScene.id]
                  : undefined;
              const prevFocusX = prevOverride?.focusX ?? prevScene?.focusX ?? sceneFocusX;
              const prevFocusY = prevOverride?.focusY ?? prevScene?.focusY ?? sceneFocusY;
              const moveT = easeInOutCubic(clamp(localT / 0.42, 0, 1));
              const subtleDrift = Math.sin(localT * Math.PI) * 0.06;

              if (inStory) {
                desiredCamX = prevScene
                  ? lerp(prevFocusX, sceneFocusX, moveT)
                  : sceneFocusX;
                desiredCamY = prevScene
                  ? lerp(prevFocusY, sceneFocusY, moveT)
                  : sceneFocusY;
                desiredZoom =
                  (prevScene
                    ? lerp(prevScene.zoom, scene.zoom, moveT)
                    : scene.zoom) + subtleDrift;
                targetCamRef.current = {
                  x: desiredCamX,
                  y: desiredCamY,
                  zoom: desiredZoom,
                };
              }

              // Spotlight tracks scene landmark in story mode, OR cursor if user hovers/pauses
              if (ptr.inside) {
                desiredSpotX = ptr.normX;
                desiredSpotY = ptr.normY;
                desiredSpotRadius = cursorSpotRadius;
                desiredSpotAlpha = 0.96;
              } else {
                desiredSpotX = sceneFocusX;
                desiredSpotY = sceneFocusY;
                desiredSpotRadius = sceneSpotRadius;
                desiredSpotAlpha = scene.spotlightAlpha;
              }

              // Fade caption softly in & out inside scene window
              const fadeIn = clamp(localT / 0.18, 0, 1);
              const fadeOut = clamp((1 - localT) / 0.18, 0, 1);
              caption = {
                lead: scene.lead,
                accent: scene.accent,
                opacity: scene.showCaption ? Math.min(fadeIn, fadeOut) : 0,
                inStory: true,
              };
            }
          }

          // Smooth camera & spotlight damping
          const camLerp = Math.min(1, dt * (inStory ? 4.2 : 7.5));
          camRef.current.x = lerp(camRef.current.x, desiredCamX, camLerp);
          camRef.current.y = lerp(camRef.current.y, desiredCamY, camLerp);
          camRef.current.zoom = lerp(camRef.current.zoom, desiredZoom, camLerp);

          const spotLerp = Math.min(1, dt * 8.5);
          spotRef.current.x = lerp(spotRef.current.x, desiredSpotX, spotLerp);
          spotRef.current.y = lerp(spotRef.current.y, desiredSpotY, spotLerp);
          spotRef.current.radius = lerp(
            spotRef.current.radius,
            desiredSpotRadius,
            Math.min(1, dt * 4.5)
          );
          spotRef.current.alpha = lerp(
            spotRef.current.alpha,
            desiredSpotAlpha,
            Math.min(1, dt * 5.0)
          );

          // Keep pure love-letter ocean in front during 0..3.6s, then sharpen masked portrait
          // smoothly right underneath as every phrase locks onto its exact pixel (3.6..7.6s)!
          const portraitOpacity =
            t < 2.6 ? 0 : clamp((t - 2.6) / 3.1, 0, 1);

          // Subtle scale settle matching the exact final locked framing
          const revealZoomFactor =
            t < SWIRL_INTRO_DURATION
              ? lerp(1.06, 1.0, easeInOutCubic(clamp((t - 2.6) / 3.3, 0, 1)))
              : 1.0;

          // Subtle living breath once reel finishes (±1.2% scale gently pulsing like a heartbeat)
          const breathZoom =
            storyFinishedRef.current
              ? 1 + Math.sin(postT * 0.78) * 0.012 * ambientFade
              : 1.0;

          const effectiveZoom = camRef.current.zoom * revealZoomFactor * breathZoom;

          // Compute exact rendered portrait rect so every flying phrase attaches pixel-for-pixel
          const imgAspect = layers.width / layers.height;
          const padX = Math.max(0, w * 0.02);
          const padY = Math.max(0, h * 0.02);
          let baseW = w - padX * 2;
          let baseH = baseW / imgAspect;
          if (baseH > h - padY * 2) {
            baseH = h - padY * 2;
            baseW = baseH * imgAspect;
          }
          const portDrawW = baseW * effectiveZoom;
          const portDrawH = baseH * effectiveZoom;
          const portDrawX = w * 0.5 - camRef.current.x * portDrawW;
          const portDrawY = h * 0.5 - camRef.current.y * portDrawH;

          renderPortraitWithSpotlight(
            ctx,
            layers,
            w,
            h,
            camRef.current.x,
            camRef.current.y,
            effectiveZoom,
            spotRef.current.x,
            spotRef.current.y,
            spotRef.current.radius,
            spotRef.current.alpha,
            colorModeRef.current,
            portraitOpacity
          );

          // Render living post-reel shimmer wave, ink glints & floating love-letter whispers
          if (storyFinishedRef.current && colorModeRef.current !== 'photo') {
            renderLivingTextAtmosphere(
              ctx,
              whispersRef.current,
              postT,
              ambientFade,
              dpr,
              portDrawX,
              portDrawY,
              portDrawW,
              portDrawH,
              textModeRef.current
            );
          }

          // Render each button's unique intro animation converging into its portrait
          if (t < SWIRL_INTRO_DURATION) {
            renderSwirlIntro(
              ctx,
              swirlRef.current,
              t,
              SWIRL_INTRO_DURATION,
              w,
              h,
              dpr,
              portDrawX,
              portDrawY,
              portDrawW,
              portDrawH,
              textModeRef.current
            );
          }

          // Smoothly fade in a few delicate floating hearts when Photo mode is selected
          ambientClockRef.current += dt;
          const targetHeartFade = colorModeRef.current === 'photo' ? 1 : 0;
          photoHeartsFadeRef.current = lerp(
            photoHeartsFadeRef.current,
            targetHeartFade,
            Math.min(1, dt * 3.5)
          );
          if (photoHeartsFadeRef.current > 0.01) {
            renderPhotoHearts(
              ctx,
              ambientClockRef.current,
              photoHeartsFadeRef.current,
              w,
              h
            );
          }

          // Subtle cinema edge vignette for deep moody atmosphere
          const vig = ctx.createRadialGradient(
            w * 0.5,
            h * 0.48,
            Math.min(w, h) * 0.25,
            w * 0.5,
            h * 0.5,
            Math.max(w, h) * 0.72
          );
          vig.addColorStop(0, 'rgba(0,0,0,0)');
          vig.addColorStop(1, 'rgba(0,0,0,0.46)');
          ctx.fillStyle = vig;
          ctx.fillRect(0, 0, w, h);

          // Report story state to UI at ~20Hz to keep React renders light
          if (now - lastUiReportRef.current > 50) {
            lastUiReportRef.current = now;
            onStoryStateChange?.({
              playing: isPlayingRef.current && !storyFinishedRef.current,
              progress: clamp(t / TOTAL_STORY_DURATION, 0, 1),
              caption,
            });
          }
        }

        ctx.restore();
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [onStoryComplete, onStoryStateChange]);

  // Helper converting viewport pointer into normalized portrait coordinates
  const screenToPortraitNorm = (clientX: number, clientY: number) => {
    const layers = layersRef.current;
    const canvas = canvasRef.current;
    if (!layers || !canvas) return { nx: 0.5, ny: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    const { w, h } = viewSizeRef.current;
    const imgAspect = layers.width / layers.height;
    const padX = Math.max(0, w * 0.02);
    const padY = Math.max(0, h * 0.02);
    let baseW = w - padX * 2;
    let baseH = baseW / imgAspect;
    if (baseH > h - padY * 2) {
      baseH = h - padY * 2;
      baseW = baseH * imgAspect;
    }

    const drawW = baseW * camRef.current.zoom;
    const drawH = baseH * camRef.current.zoom;
    const drawX = w * 0.5 - camRef.current.x * drawW;
    const drawY = h * 0.5 - camRef.current.y * drawH;

    return {
      nx: clamp((px - drawX) / drawW, 0, 1),
      ny: clamp((py - drawY) / drawH, 0, 1),
    };
  };

  const beginPinchIfReady = () => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length >= 2) {
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      pinchStateRef.current = {
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startZoom: targetCamRef.current.zoom,
        lastMidX: (pts[0].x + pts[1].x) * 0.5,
        lastMidY: (pts[0].y + pts[1].y) * 0.5,
      };
      pointerRef.current.dragging = false;
    } else {
      pinchStateRef.current = null;
    }
  };

  const canInteractZoom = () => storyFinishedRef.current || !isPlayingRef.current;

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pointers = activePointersRef.current;
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger pinch-to-zoom & pan for mobile / touch screens
    if (pointers.size >= 2 && pinchStateRef.current && canInteractZoom()) {
      const pts = Array.from(pointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.max(10, Math.hypot(dx, dy));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;

      const pinch = pinchStateRef.current;
      const prevZoom = targetCamRef.current.zoom;
      const nextZoom = clamp(
        pinch.startZoom * (dist / pinch.startDist),
        1.0,
        4.5
      );

      // Anchor zoom gently around the midpoint between both fingers
      const { nx, ny } = screenToPortraitNorm(midX, midY);
      if (nextZoom <= 1.03) {
        targetCamRef.current.zoom = 1.0;
        targetCamRef.current.x = 0.5;
        targetCamRef.current.y = 0.48;
      } else {
        targetCamRef.current.zoom = nextZoom;
        const { w, h } = viewSizeRef.current;
        const panDx = midX - pinch.lastMidX;
        const panDy = midY - pinch.lastMidY;
        const sensitivity = 1 / (Math.min(w, h) * nextZoom * 0.85);
        const pull = Math.max(0, Math.min(0.25, (nextZoom - prevZoom) * 0.2));
        targetCamRef.current.x = clamp(
          lerp(targetCamRef.current.x, nx, pull) - panDx * sensitivity,
          0.05,
          0.95
        );
        targetCamRef.current.y = clamp(
          lerp(targetCamRef.current.y, ny, pull) - panDy * sensitivity,
          0.05,
          0.95
        );
      }

      pinch.lastMidX = midX;
      pinch.lastMidY = midY;
      pointerRef.current.inside = true;
      pointerRef.current.normX = nx;
      pointerRef.current.normY = ny;
      return;
    }

    const { nx, ny } = screenToPortraitNorm(e.clientX, e.clientY);
    pointerRef.current.inside = true;
    pointerRef.current.normX = nx;
    pointerRef.current.normY = ny;

    if (pointerRef.current.dragging && camRef.current.zoom > 1.04) {
      const layers = layersRef.current;
      if (layers) {
        const dx = e.clientX - pointerRef.current.lastClientX;
        const dy = e.clientY - pointerRef.current.lastClientY;
        const { w, h } = viewSizeRef.current;
        const sensitivity = 1 / (Math.min(w, h) * camRef.current.zoom * 0.85);
        targetCamRef.current.x = clamp(
          targetCamRef.current.x - dx * sensitivity,
          0.05,
          0.95
        );
        targetCamRef.current.y = clamp(
          targetCamRef.current.y - dy * sensitivity,
          0.05,
          0.95
        );
      }
      pointerRef.current.lastClientX = e.clientX;
      pointerRef.current.lastClientY = e.clientY;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture isn't supported for this event
    }

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2) {
      beginPinchIfReady();
      return;
    }

    const { nx, ny } = screenToPortraitNorm(e.clientX, e.clientY);
    pointerRef.current.inside = true;
    pointerRef.current.normX = nx;
    pointerRef.current.normY = ny;
    pointerRef.current.dragging = true;
    pointerRef.current.lastClientX = e.clientX;
    pointerRef.current.lastClientY = e.clientY;

    // Double-tap / double-click to quickly zoom in on the tapped letters (or reset to 1x)
    if (canInteractZoom()) {
      const now = performance.now();
      const prevTap = lastTapRef.current;
      const distFromPrev = Math.hypot(
        e.clientX - prevTap.x,
        e.clientY - prevTap.y
      );
      if (now - prevTap.time < 300 && distFromPrev < 28) {
        if (targetCamRef.current.zoom > 1.35) {
          targetCamRef.current = { x: 0.5, y: 0.48, zoom: 1.0 };
        } else {
          targetCamRef.current = {
            x: clamp(nx, 0.08, 0.92),
            y: clamp(ny, 0.08, 0.92),
            zoom: 2.8,
          };
        }
        lastTapRef.current = { time: 0, x: 0, y: 0 };
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      pointerRef.current.dragging = true;
      pointerRef.current.lastClientX = remaining.x;
      pointerRef.current.lastClientY = remaining.y;
    } else if (activePointersRef.current.size === 0) {
      pointerRef.current.dragging = false;
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      pointerRef.current.inside = false;
      pointerRef.current.dragging = false;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!canInteractZoom()) return;
    const delta = -e.deltaY * 0.0018;
    const nextZoom = clamp(targetCamRef.current.zoom + delta, 1.0, 4.5);
    targetCamRef.current.zoom = nextZoom;
    if (nextZoom <= 1.03) {
      targetCamRef.current.x = 0.5;
      targetCamRef.current.y = 0.48;
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#050505] select-none touch-none"
    >
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerLeave}
        onPointerLeave={handlePointerLeave}
        onWheel={handleWheel}
        className="block h-full w-full cursor-crosshair touch-none"
        aria-label="Cinematic micro-text portrait filled with I love you, mi vida, and long-distance love quotes"
      />

      {loadState === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#050505] px-6 text-center">
          <p className="font-display text-2xl italic text-[#fbf8f6]">
            Unable to load portrait photograph
          </p>
          <p className="mt-2 text-sm text-[#fbf8f6]/60">
            Please refresh the page to try again.
          </p>
        </div>
      )}
    </div>
  );
});
