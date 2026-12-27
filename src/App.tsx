import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CinematicPortraitStage,
  type ActiveCaption,
  type CinematicPortraitHandle,
} from './components/CinematicPortraitStage';
import {
  COLOR_MUSIC_SRC,
  LONG_DISTANCE_QUOTES,
  MUSIC_BY_TEXT_MODE,
  PHOTO_MUSIC_SRC,
  SPOTLIGHT_MUSIC_SRC,
  TOTAL_STORY_DURATION,
  type ColorRevealMode,
  type TextLayerMode,
} from './loveContent';
import {
  startReelVideoRecording,
  type ReelRecorderHandle,
  type VideoOverlayState,
} from './videoRecorder';

type MusicTrackKey = TextLayerMode | ColorRevealMode;

const TEXT_OPTIONS: { value: TextLayerMode; label: string }[] = [
  { value: 'mivida', label: 'Mi Vida' },
  { value: 'languages', label: 'Languages' },
  { value: 'quotes', label: 'Love Lines' },
];

const COLOR_OPTIONS: { value: ColorRevealMode; label: string }[] = [
  { value: 'spotlight', label: 'Spotlight' },
  { value: 'color', label: 'Color' },
  { value: 'photo', label: 'Photo' },
];

export default function App() {
  const stageRef = useRef<CinematicPortraitHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const customUrlRef = useRef<string | null>(null);
  const userMutedRef = useRef<boolean>(false);
  const currentTrackRef = useRef<string>(MUSIC_BY_TEXT_MODE.mivida);
  const [textMode, setTextMode] = useState<TextLayerMode>('mivida');
  const [colorMode, setColorMode] = useState<ColorRevealMode>('spotlight');
  const [activeMusicKey, setActiveMusicKey] = useState<MusicTrackKey>('mivida');
  const [isPlaying, setIsPlaying] = useState(true);
  const [storyComplete, setStoryComplete] = useState(false);
  const [storyProgress, setStoryProgress] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [videoStatus, setVideoStatus] = useState<
    'idle' | 'preparing' | 'recording' | 'saving' | 'saved'
  >('idle');
  const [videoElapsedSec, setVideoElapsedSec] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const recorderRef = useRef<ReelRecorderHandle | null>(null);
  const videoOverlayRef = useRef<VideoOverlayState>({
    lead: '',
    accent: '',
    captionOpacity: 0,
    signatureOpacity: 0,
    elapsedSec: 0,
  });

  const activeTrackSrc =
    activeMusicKey === 'spotlight'
      ? SPOTLIGHT_MUSIC_SRC
      : activeMusicKey === 'color'
        ? COLOR_MUSIC_SRC
        : activeMusicKey === 'photo'
          ? PHOTO_MUSIC_SRC
          : MUSIC_BY_TEXT_MODE[activeMusicKey];

  // Caption driven by choreographed story during reel, or rotating LDR quotes in explore mode
  const [storyCaption, setStoryCaption] = useState<ActiveCaption>({
    lead: '',
    accent: '',
    opacity: 0,
    inStory: true,
  });
  const [quoteIdx, setQuoteIdx] = useState(0);

  // Auto-cycle through all 18 long-distance quotes gently after the story finishes
  useEffect(() => {
    if (!storyComplete) return;
    const timer = window.setInterval(() => {
      setQuoteIdx((prev) => (prev + 1) % LONG_DISTANCE_QUOTES.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [storyComplete]);

  const handleStoryStateChange = useCallback(
    (state: { playing: boolean; progress: number; caption: ActiveCaption }) => {
      setStoryProgress(state.progress);
      setStoryCaption(state.caption);
    },
    []
  );

  // Music plays continuously all the time without pausing when the reel ends
  const handleStoryComplete = useCallback(() => {
    setStoryComplete(true);
    setIsPlaying(false);
    if (recorderRef.current) {
      setVideoStatus('saving');
      recorderRef.current.stop();
      recorderRef.current = null;
    }
  }, []);

  // Try starting background music immediately; if browser blocks autoplay, unlock on first tap/click
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = 0.55;

    const tryPlay = () => {
      if (userMutedRef.current) return;
      audio
        .play()
        .then(() => {
          setMusicPlaying(true);
          cleanupListeners();
        })
        .catch(() => {
          setMusicPlaying(false);
        });
    };

    const cleanupListeners = () => {
      window.removeEventListener('pointerdown', tryPlay, true);
      window.removeEventListener('keydown', tryPlay, true);
    };

    tryPlay();
    window.addEventListener('pointerdown', tryPlay, { capture: true, passive: true });
    window.addEventListener('keydown', tryPlay, { capture: true, passive: true });

    return () => {
      cleanupListeners();
    };
  }, []);

  // Switch track seamlessly whenever activeTrackSrc changes (Mi Vida / Languages / Love Lines / Spotlight)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (currentTrackRef.current === activeTrackSrc) return;
    currentTrackRef.current = activeTrackSrc;

    try {
      audio.currentTime = 0;
    } catch {
      // Newly assigned src already starts at 0 before metadata loads
    }
    if (!userMutedRef.current) {
      audio
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => setMusicPlaying(false));
    }
  }, [activeTrackSrc]);

  const handleToggleMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused || musicMuted) {
      userMutedRef.current = false;
      audio.muted = false;
      setMusicMuted(false);
      audio
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => setMusicPlaying(false));
    } else {
      userMutedRef.current = true;
      audio.pause();
      setMusicMuted(true);
      setMusicPlaying(false);
    }
  }, [musicMuted]);

  const handleReplay = useCallback(() => {
    setStoryComplete(false);
    setStoryProgress(0);
    setIsPlaying(true);
    stageRef.current?.replay();

    const audio = audioRef.current;
    if (audio) {
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore if audio metadata is not ready yet
      }
      if (!userMutedRef.current) {
        audio
          .play()
          .then(() => setMusicPlaying(true))
          .catch(() => setMusicPlaying(false));
      }
    }
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (storyComplete) {
      handleReplay();
      return;
    }
    setIsPlaying((prev) => !prev);
  }, [storyComplete, handleReplay]);

  const storyElapsedSec = storyComplete
    ? TOTAL_STORY_DURATION
    : storyProgress * TOTAL_STORY_DURATION;
  const showSignature = storyComplete || storyElapsedSec >= 5;
  const showQuotes = storyComplete || storyElapsedSec >= 3;

  const activeExploreQuote = LONG_DISTANCE_QUOTES[quoteIdx];
  const showingStoryCaption =
    !storyComplete && storyCaption.inStory && storyCaption.opacity > 0.01;
  const displayedLead = showingStoryCaption
    ? storyCaption.lead
    : activeExploreQuote.lead;
  const displayedAccent = showingStoryCaption
    ? storyCaption.accent
    : activeExploreQuote.accent;
  const captionOpacity = !showQuotes
    ? 0
    : showingStoryCaption
      ? storyCaption.opacity
      : storyComplete
        ? 1
        : 0;

  // Keep latest overlay state synced for the real-time video compositor
  videoOverlayRef.current = {
    lead: displayedLead,
    accent: displayedAccent,
    captionOpacity,
    signatureOpacity: showSignature ? 1 : 0,
    elapsedSec: storyElapsedSec,
  };

  const handleSave = useCallback(() => {
    stageRef.current?.exportImage(displayedLead, displayedAccent);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  }, [displayedLead, displayedAccent]);

  const resumeLiveAudioAfterExport = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !userMutedRef.current) {
      audio
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => setMusicPlaying(false));
    }
  }, []);

  const handleToggleVideoExport = useCallback(async () => {
    setVideoError(null);

    // If currently recording, stop early and still save the video
    if (recorderRef.current) {
      setVideoStatus('saving');
      const handle = recorderRef.current;
      recorderRef.current = null;
      handle.stop();
      return;
    }

    if (videoStatus === 'preparing' || videoStatus === 'saving') return;

    const sourceCanvas = stageRef.current?.getCanvasElement();
    if (!sourceCanvas) {
      setVideoError('Portrait canvas is not ready yet.');
      return;
    }

    setVideoStatus('preparing');
    setVideoElapsedSec(0);

    // Pause live <audio> while recording to prevent double playback/echo
    const liveAudio = audioRef.current;
    if (liveAudio) {
      liveAudio.pause();
    }

    try {
      // Restart reel cleanly from 0s before starting capture
      setStoryComplete(false);
      setStoryProgress(0);
      setIsPlaying(true);
      stageRef.current?.replay();

      const handle = await startReelVideoRecording({
        sourceCanvas,
        audioSrc: activeTrackSrc,
        filenameBase: `mi-vida-${textMode}`,
        hearLiveAudio: !userMutedRef.current,
        getOverlayState: () => videoOverlayRef.current,
        onProgress: (sec) => setVideoElapsedSec(sec),
        onComplete: () => {
          recorderRef.current = null;
          setVideoStatus('saved');
          resumeLiveAudioAfterExport();
          window.setTimeout(() => setVideoStatus('idle'), 2200);
        },
        onError: (msg) => {
          recorderRef.current = null;
          setVideoStatus('idle');
          setVideoError(msg);
          resumeLiveAudioAfterExport();
          window.setTimeout(() => setVideoError(null), 4500);
        },
      });

      // Reset reel clock right at capture start so audio and video stay tightly synced
      setStoryComplete(false);
      setStoryProgress(0);
      setIsPlaying(true);
      stageRef.current?.replay();

      recorderRef.current = handle;
      setVideoStatus('recording');
    } catch (err) {
      recorderRef.current = null;
      setVideoStatus('idle');
      setVideoError(
        err instanceof Error ? err.message : 'Unable to save video.'
      );
      resumeLiveAudioAfterExport();
      window.setTimeout(() => setVideoError(null), 4500);
    }
  }, [activeTrackSrc, resumeLiveAudioAfterExport, textMode, videoStatus]);

  useEffect(() => {
    return () => {
      if (recorderRef.current) {
        recorderRef.current.cancel();
        recorderRef.current = null;
      }
    };
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (customUrlRef.current) {
        URL.revokeObjectURL(customUrlRef.current);
      }
      const url = URL.createObjectURL(file);
      customUrlRef.current = url;
      setStoryComplete(false);
      setStoryProgress(0);
      setIsPlaying(true);
      stageRef.current?.loadCustomImage(url);
      const audio = audioRef.current;
      if (audio && !userMutedRef.current && audio.paused) {
        audio
          .play()
          .then(() => setMusicPlaying(true))
          .catch(() => setMusicPlaying(false));
      }
      e.target.value = '';
    },
    []
  );

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showExitBtn, setShowExitBtn] = useState(false);
  const exitHideTimerRef = useRef<number | null>(null);

  const handleToggleFullscreen = useCallback(() => {
    const next = !isFullscreen;
    setShowExitBtn(false);
    if (exitHideTimerRef.current !== null) {
      window.clearTimeout(exitHideTimerRef.current);
      exitHideTimerRef.current = null;
    }
    setIsFullscreen(next);
    if (next) {
      document.documentElement.requestFullscreen?.().catch(() => {
        // Iframe/mobile browsers may block native fullscreen; UI-free view still works
      });
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [isFullscreen]);

  // In full screen, keep Exit hidden until the user taps the screen, then auto-hide after 3.5s
  useEffect(() => {
    if (!isFullscreen) {
      setShowExitBtn(false);
      if (exitHideTimerRef.current !== null) {
        window.clearTimeout(exitHideTimerRef.current);
        exitHideTimerRef.current = null;
      }
      return;
    }

    const revealExit = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-exit-fullscreen]')) return;

      setShowExitBtn(true);
      if (exitHideTimerRef.current !== null) {
        window.clearTimeout(exitHideTimerRef.current);
      }
      exitHideTimerRef.current = window.setTimeout(() => {
        setShowExitBtn(false);
        exitHideTimerRef.current = null;
      }, 3500);
    };

    window.addEventListener('pointerdown', revealExit, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', revealExit);
      if (exitHideTimerRef.current !== null) {
        window.clearTimeout(exitHideTimerRef.current);
        exitHideTimerRef.current = null;
      }
    };
  }, [isFullscreen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (customUrlRef.current) {
        URL.revokeObjectURL(customUrlRef.current);
      }
    };
  }, []);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#050505] text-[#fbf8f6]">
      {/* Looping background music */}
      <audio
        ref={audioRef}
        src={activeTrackSrc}
        loop
        preload="auto"
        onPlay={() => setMusicPlaying(true)}
        onPause={() => setMusicPlaying(false)}
      />

      {/* Subtle hairline story progress along top edge */}
      {!storyComplete && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-[#fbf8f6]/10"
          aria-hidden="true"
        >
          <div
            className="h-full bg-[#f29b9f]/85 transition-[width] duration-100 ease-linear"
            style={{ width: `${Math.round(storyProgress * 100)}%` }}
          />
        </div>
      )}

      {/* Full-viewport cinematic portrait canvas */}
      <CinematicPortraitStage
        ref={stageRef}
        textMode={textMode}
        colorMode={colorMode}
        isPlaying={isPlaying}
        onStoryStateChange={handleStoryStateChange}
        onStoryComplete={handleStoryComplete}
      />

      {/* Minimal floating top header (hides all other buttons in full screen) */}
      {isFullscreen ? (
        <button
          type="button"
          data-exit-fullscreen
          onClick={handleToggleFullscreen}
          aria-label="Exit full screen"
          tabIndex={showExitBtn ? 0 : -1}
          className={`fixed top-4 right-4 z-30 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#fbf8f6]/18 bg-[#0d0a0c]/65 px-3 py-1.5 text-xs font-medium text-[#fbf8f6]/90 backdrop-blur-md transition-opacity duration-300 hover:border-[#f29b9f]/55 hover:bg-[#0d0a0c]/85 hover:text-[#fbf8f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0 ${
            showExitBtn ? 'opacity-90 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <Minimize2 className="h-3.5 w-3.5 text-[#f29b9f]" aria-hidden="true" />
          <span>Exit</span>
        </button>
      ) : (
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-[#050505]/80 via-[#050505]/30 to-transparent px-3.5 py-4 sm:gap-6 sm:px-8 sm:py-5">
          <span className="font-display text-2xl font-medium italic tracking-[0.01em] text-[#fbf8f6] whitespace-nowrap shrink-0">
            Mi Vida
          </span>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleMusic}
              aria-label={musicPlaying && !musicMuted ? 'Mute music' : 'Play music'}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#fbf8f6]/14 bg-[#0d0a0c]/65 px-3 py-2 text-xs font-medium text-[#fbf8f6]/92 backdrop-blur-md transition-colors hover:border-[#f29b9f]/55 hover:bg-[#f29b9f]/14 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0 sm:gap-2 sm:px-3.5"
            >
              {musicPlaying && !musicMuted ? (
                <Volume2 className="h-3.5 w-3.5 text-[#f29b9f]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#fbf8f6]/70" aria-hidden="true" />
              )}
              <span>
                {musicPlaying && !musicMuted ? 'Sound On' : musicMuted ? 'Muted' : 'Play Music'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#fbf8f6]/14 bg-[#0d0a0c]/65 px-3 py-2 text-xs font-medium text-[#fbf8f6]/92 backdrop-blur-md transition-colors hover:border-[#f29b9f]/55 hover:bg-[#f29b9f]/14 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0 sm:gap-2 sm:px-3.5"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#fbf8f6]/85" aria-hidden="true" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label="Enter full screen"
              title="Full screen"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#fbf8f6]/14 bg-[#0d0a0c]/65 px-2.5 py-2 text-xs font-medium text-[#fbf8f6]/92 backdrop-blur-md transition-colors hover:border-[#f29b9f]/55 hover:bg-[#f29b9f]/14 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0 sm:px-3.5"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#fbf8f6]/85" aria-hidden="true" />
              <span className="hidden sm:inline">Full Screen</span>
            </button>
          </div>
        </header>
      )}

      {/* Bottom floating reel caption + single-line control dock */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 bg-gradient-to-t from-[#050505]/92 via-[#050505]/50 to-transparent px-4 pt-12 sm:gap-3 sm:px-6 ${
          isFullscreen ? 'pb-6 sm:pb-8' : 'pb-4 sm:pb-5'
        }`}
      >
        {/* Always-visible stylish signature above the quotes (fades in 5s after animation starts) */}
        <div
          className={`flex max-w-full items-center justify-center gap-2 transition-opacity duration-700 sm:gap-3 ${
            showSignature ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden={!showSignature}
        >
          <span
            className="h-px w-5 shrink-0 bg-gradient-to-r from-transparent to-[#f29b9f]/70 sm:w-12"
            aria-hidden="true"
          />
          <p className="flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5 text-center [text-shadow:0_2px_12px_rgba(0,0,0,0.95)]">
            <span className="font-display text-base italic font-medium tracking-[0.04em] text-[#fbf8f6]/92 sm:text-lg whitespace-nowrap">
              Your Person:
            </span>
            <span className="inline-block font-sans text-sm font-semibold tracking-[0.08em] text-[#f6b89e] [text-shadow:0_0_14px_rgba(242,155,159,0.7),0_1px_10px_rgba(0,0,0,0.95)] sm:text-base whitespace-nowrap">
              卩sч匚hoti匚
            </span>
          </p>
          <span
            className="h-px w-5 shrink-0 bg-gradient-to-l from-transparent to-[#f29b9f]/70 sm:w-12"
            aria-hidden="true"
          />
        </div>

        {/* Iconic video-style floating italic caption (fades in 3s after animation starts) */}
        <div
          className="flex min-h-[3.2rem] max-w-3xl items-center justify-center gap-3 text-center transition-opacity duration-700"
          style={{ opacity: captionOpacity }}
          aria-live="polite"
        >
          {storyComplete && !isFullscreen && (
            <button
              type="button"
              onClick={() =>
                setQuoteIdx(
                  (prev) =>
                    (prev - 1 + LONG_DISTANCE_QUOTES.length) %
                    LONG_DISTANCE_QUOTES.length
                )
              }
              aria-label="Previous love quote"
              className="pointer-events-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#fbf8f6]/55 transition-colors hover:bg-[#fbf8f6]/10 hover:text-[#fbf8f6] focus-visible:outline-2 focus-visible:outline-[#f29b9f]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <p
            className="font-display text-balance text-[clamp(1.55rem,3.6vw,2.75rem)] font-medium italic leading-[1.15] tracking-[-0.01em] text-[#fbf8f6] drop-shadow-[0_2px_18px_rgba(0,0,0,0.95)]"
          >
            {displayedLead}
            <span className="text-[#f29b9f]">{displayedAccent}</span>
          </p>

          {storyComplete && !isFullscreen && (
            <button
              type="button"
              onClick={() =>
                setQuoteIdx((prev) => (prev + 1) % LONG_DISTANCE_QUOTES.length)
              }
              aria-label="Next love quote"
              className="pointer-events-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#fbf8f6]/55 transition-colors hover:bg-[#fbf8f6]/10 hover:text-[#fbf8f6] focus-visible:outline-2 focus-visible:outline-[#f29b9f]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Quiet poetic whisper line in explore mode */}
        {storyComplete && !isFullscreen && (
          <p className="max-w-lg text-center text-xs tracking-[0.01em] text-[#fbf8f6]/60">
            <span className="sm:hidden">
              Pinch or double-tap to zoom · drag to read the letters
            </span>
            <span className="hidden sm:inline">
              Move cursor to shine color · scroll or double-click to zoom
            </span>
          </p>
        )}

        {/* Single-line minimal bottom control bar */}
        {!isFullscreen && (
        <nav
          aria-label="Portrait controls"
          className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#fbf8f6]/12 bg-[#0d0a0c]/82 p-1.5 backdrop-blur-md no-scrollbar"
        >
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#f29b9f]/16 px-3 py-1.5 text-xs font-medium text-[#fbf8f6] transition-colors hover:bg-[#f29b9f]/28 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0"
          >
            {storyComplete || !isPlaying ? (
              <Play className="h-3.5 w-3.5 text-[#f29b9f]" aria-hidden="true" />
            ) : (
              <Pause className="h-3.5 w-3.5 text-[#f29b9f]" aria-hidden="true" />
            )}
            <span>{storyComplete ? 'Play Reel' : isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <span
            className="mx-1 h-5 w-px bg-[#fbf8f6]/14 shrink-0"
            aria-hidden="true"
          />

          <div
            role="group"
            aria-label="Text layer"
            className="flex items-center gap-0.5 shrink-0"
          >
            {TEXT_OPTIONS.map((opt) => {
              const active = textMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setTextMode(opt.value);
                    setActiveMusicKey(opt.value);
                    setStoryComplete(false);
                    setStoryProgress(0);
                    setIsPlaying(true);
                  }}
                  aria-pressed={active}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#fbf8f6]/18 text-[#fbf8f6]'
                      : 'text-[#fbf8f6]/68 hover:bg-[#fbf8f6]/8 hover:text-[#fbf8f6]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <span
            className="mx-1 h-5 w-px bg-[#fbf8f6]/14 shrink-0"
            aria-hidden="true"
          />

          <div
            role="group"
            aria-label="Color style"
            className="flex items-center gap-0.5 shrink-0"
          >
            {COLOR_OPTIONS.map((opt) => {
              const active = colorMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setColorMode(opt.value);
                    setActiveMusicKey(opt.value);
                  }}
                  aria-pressed={active}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#fbf8f6]/18 text-[#fbf8f6]'
                      : 'text-[#fbf8f6]/68 hover:bg-[#fbf8f6]/8 hover:text-[#fbf8f6]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <span
            className="mx-1 h-5 w-px bg-[#fbf8f6]/14 shrink-0"
            aria-hidden="true"
          />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Choose portrait photograph"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#fbf8f6]/80 transition-colors hover:bg-[#fbf8f6]/10 hover:text-[#fbf8f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#fbf8f6]/80 transition-colors hover:bg-[#fbf8f6]/10 hover:text-[#fbf8f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{savedNotice ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleVideoExport}
            aria-label={
              videoStatus === 'recording'
                ? 'Stop and save video with audio'
                : 'Save reel as video with audio'
            }
            disabled={videoStatus === 'preparing' || videoStatus === 'saving'}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f29b9f] whitespace-nowrap shrink-0 disabled:opacity-60 ${
              videoStatus === 'recording'
                ? 'bg-[#c84b3e]/35 text-[#fbf8f6] hover:bg-[#c84b3e]/50'
                : 'text-[#fbf8f6]/85 hover:bg-[#fbf8f6]/10 hover:text-[#fbf8f6]'
            }`}
          >
            {videoStatus === 'recording' ? (
              <Square className="h-3.5 w-3.5 fill-[#ff8f85] text-[#ff8f85]" aria-hidden="true" />
            ) : (
              <Video className="h-3.5 w-3.5 text-[#f29b9f]" aria-hidden="true" />
            )}
            <span>
              {videoStatus === 'preparing'
                ? 'Starting...'
                : videoStatus === 'recording'
                  ? `Stop ${videoElapsedSec}s`
                  : videoStatus === 'saving'
                    ? 'Saving...'
                    : videoStatus === 'saved'
                      ? 'Video Saved'
                      : 'Video'}
            </span>
          </button>
        </nav>
        )}

        {videoError && (
          <p className="text-center text-xs text-[#f6b89e]" role="status">
            {videoError}
          </p>
        )}
      </div>
    </div>
  );
}
