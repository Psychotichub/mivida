export const NEW_PORTRAIT_IMAGE_SRC = '/assets/mylove/12_5cebb9fb.jpeg';
export const FALLBACK_PORTRAIT_IMAGE_SRC = '/assets/mylove/12_5cebb9fb.jpeg';
export const BACKGROUND_MUSIC_SRC = '/assets/mylove/alfaz_87fc7fdb_87fc7fdb.mp3';

export type TextLayerMode = 'mivida' | 'languages' | 'quotes';
export type ColorRevealMode = 'spotlight' | 'color' | 'photo';

export const PORTRAIT_BY_TEXT_MODE: Record<TextLayerMode, string> = {
  mivida: '/assets/mylove/12_5cebb9fb.jpeg',
  languages: '/assets/mylove/languages_portrait.jpeg',
  quotes: '/assets/mylove/lovelines_portrait.jpeg',
};

export const MUSIC_BY_TEXT_MODE: Record<TextLayerMode, string> = {
  mivida: '/assets/mylove/alfaz_87fc7fdb_87fc7fdb.mp3',
  languages: '/assets/mylove/alfaz_1_041b2409.mp3',
  quotes: '/assets/mylove/alfaz_2_3943a7ce.mp3',
};

export const SPOTLIGHT_MUSIC_SRC = '/assets/mylove/perfect_1_2d20838a.mp3';
export const COLOR_MUSIC_SRC = '/assets/mylove/I_Think_They_Call_This_Love_99284605.mp3';
export const PHOTO_MUSIC_SRC = '/assets/mylove/lakhau_hajarau_a6ee1ded.mp3';

export interface LoveQuote {
  id: string;
  lead: string;
  accent: string;
  note: string;
  tag: string;
}

export interface SwirlWordItem {
  text: string;
  color: string;
  isItalic?: boolean;
}

export interface StoryScene {
  id: string;
  startSec: number;
  endSec: number;
  // Normalized target center (0..1) inside the portrait box
  focusX: number;
  focusY: number;
  // Camera zoom factor (1 = full portrait fits viewport)
  zoom: number;
  // Spotlight radius relative to portrait width (0 = monochrome only)
  spotlightRadius: number;
  spotlightAlpha: number;
  // Caption displayed cleanly like the reference reel
  lead: string;
  accent: string;
  showCaption: boolean;
}

// Color-accented phrases for the glowing swirling opening wall (matches video energy)
export const MULTILINGUAL_LOVE_WALL: SwirlWordItem[] = [
  { text: 'I love you', color: '#f7d06b' },
  { text: 'mi vida', color: '#f28fa3', isItalic: true },
  { text: 'Te amo', color: '#ff9d7e' },
  { text: "Je t'aime", color: '#cbb0f8', isItalic: true },
  { text: 'Ich liebe dich', color: '#f5b870' },
  { text: 'Ti amo', color: '#ef86a4', isItalic: true },
  { text: 'Te iubesc', color: '#f7d06b' },
  { text: 'Seni seviyorum', color: '#ffad8c' },
  { text: 'Eu te amo', color: '#d4b5f9', isItalic: true },
  { text: 'Я тебя люблю', color: '#f2989e' },
  { text: '愛してる', color: '#f9d483' },
  { text: '사랑해', color: '#f497b6' },
  { text: 'मैं तुमसे प्यार करता हूँ', color: '#ffba92' },
  { text: 'আমি তোমায় ভালোবাসি', color: '#cbb4f7' },
  { text: 'أحبك', color: '#f5c278' },
  { text: "Σ' αγαπώ", color: '#f08fa8' },
  { text: 'Ik hou van jou', color: '#f9d078' },
  { text: 'Jag älskar dig', color: '#ffa38f' },
  { text: 'Kocham cię', color: '#d0b6f8' },
  { text: 'Mahal kita', color: '#f5989e', isItalic: true },
  { text: 'Anh yêu em', color: '#f7d06b' },
  { text: 'ฉันรักคุณ', color: '#ef8fb2' },
  { text: 'Nakupenda', color: '#ffb58d' },
  { text: 'Volim te', color: '#cfb3f8' },
  { text: 'Szeretlek', color: '#f6d27a' },
  { text: 'Ndagukunda', color: '#f38da5' },
  { text: 'Miluji tě', color: '#ffa885' },
  { text: 'Lúbim ťa', color: '#c8b0f5' },
  { text: 'Armastan sind', color: '#f5cc73' },
  { text: 'Maite zaitut', color: '#f295ab' },
];

// Dense repeating phrases used to paint the razor-sharp portrait text mask
export const MICRO_TEXT_BANKS: Record<TextLayerMode, string[]> = {
  mivida: [
    'I love you',
    'mi vida',
    'i love you',
    'Mi Vida',
    'I love you mi vida',
    'always you',
  ],
  languages: [
    'I love you',
    'mi vida',
    'Te amo',
    "Je t'aime",
    'Ti amo',
    'Ich liebe dich',
    'Te iubesc',
    'Seni seviyorum',
    'Eu te amo',
    'Mahal kita',
    '愛してる',
    '사랑해',
    'Я тебя люблю',
    'Ik hou van jou',
    'Jag älskar dig',
    'Kocham cię',
    'Ndagukunda',
    'Szeretlek',
    'Volim te',
    'Miluji tě',
    'Nakupenda',
    'Armastan sind',
    'Anh yêu em',
    '我爱你',
    'أحبك',
    "Σ' αγαπώ",
    'मैं तुमसे प्यार करता हूँ',
    'আমি তোমায় ভালোবাসি',
  ],
  quotes: [
    'I love you across every mile',
    'mi vida, you are my home',
    'same moon, same sky, only you',
    'distance means so little when you mean so much',
    'every late-night call feels like holding your hand',
    'no ocean can quiet how deeply I love you',
    'counting down the days until I see your smile',
    'even far apart, my heart lives right beside yours',
    'every heartbeat whispers mi vida',
    'I love your eyes, your laugh, every little thing',
    'until the miles turn into footsteps',
  ],
};

// Heartfelt collection of long-distance love quotes (shown during reel & in Love Notes viewer)
export const LONG_DISTANCE_QUOTES: LoveQuote[] = [
  {
    id: 'become-you',
    lead: '...until it became ',
    accent: 'you',
    note: 'I could write "I love you" a thousand times in every language on earth, and somehow every single letter still bends back toward your face.',
    tag: 'Always',
  },
  {
    id: 'eyes',
    lead: 'Across every mile, I love your ',
    accent: 'eyes',
    note: 'Even through a tiny glowing screen at 2 a.m., looking into your eyes slows down the whole noisy world and makes me feel completely at home.',
    tag: 'Closer',
  },
  {
    id: 'smile',
    lead: 'Through every call, I love your ',
    accent: 'smile',
    note: 'There are hundreds of miles between us right now, yet one soft smile from you travels straight into my chest faster than light.',
    tag: 'Distance',
  },
  {
    id: 'little-things',
    lead: 'I love every little ',
    accent: 'thing',
    note: 'The way you tuck flowers behind your ear, the quiet way you listen, the tiny pause before you laugh—distance only made me notice you even more deeply.',
    tag: 'Memory',
  },
  {
    id: 'same-moon',
    lead: 'Same moon, different skies, only ',
    accent: 'you',
    note: 'Whenever the miles feel heavy, I step outside and look at the moon—knowing it watches over you too makes the night feel mercifully small.',
    tag: 'Night',
  },
  {
    id: 'meaning',
    lead: 'Distance means so little when ',
    accent: 'you mean everything',
    note: 'People worry about maps and time zones. I stopped measuring us in kilometers the moment I realized my peace lives in your voice.',
    tag: 'Promise',
  },
  {
    id: 'home',
    lead: 'My home is not a place—it is ',
    accent: 'mi vida',
    note: 'Wherever you wake up, wherever your coffee gets cold while we talk, that is the only coordinate on this planet that truly feels like home to me.',
    tag: 'Home',
  },
  {
    id: 'countdown',
    lead: 'Counting every sunrise until I ',
    accent: 'hold you',
    note: 'Every page torn off the calendar is one less day of missing you from afar, and one day closer to trading screens for your arms.',
    tag: 'Waiting',
  },
  {
    id: 'voice',
    lead: 'Your voice carries across every ',
    accent: 'ocean',
    note: 'Some people have favorite songs. I have the sound of you saying my name softly when you are sleepy and refusing to hang up first.',
    tag: 'Calls',
  },
  {
    id: 'forever-closer',
    lead: 'No time zone can ever undo ',
    accent: 'us',
    note: 'Even when my morning is your evening, loving you never waits for the clock to line up. You are my first thought and my last whisper.',
    tag: 'Time',
  },
  {
    id: 'missing',
    lead: 'Missing you is just my heart ',
    accent: 'loving out loud',
    note: 'If I miss you too much on ordinary Tuesdays, it is only because ordinary moments feel incomplete without sharing them with you.',
    tag: 'Longing',
  },
  {
    id: 'worth-wait',
    lead: 'Every mile will make our hug ',
    accent: 'worth it',
    note: 'One day the word goodbye will turn into see you tonight—and every patient night we waited will melt away in a single second.',
    tag: 'Someday',
  },
  {
    id: 'quiet-love',
    lead: 'In every quiet crowd, I look for ',
    accent: 'you',
    note: 'Distance tried to teach me how to be alone, and instead it proved how effortlessly you fill every corner of my mind without even being in the room.',
    tag: 'Devotion',
  },
  {
    id: 'dreaming',
    lead: 'Until I wake beside you, meet me in my ',
    accent: 'dreams',
    note: 'Until our shadows finally touch on the same sidewalk, I will keep sending you quiet prayers, soft songs, and every piece of my heart.',
    tag: 'Tonight',
  },
  {
    id: 'gentle-patience',
    lead: 'I love you patiently, loudly, and ',
    accent: 'completely',
    note: 'I do not just love you when it is easy. I love you through bad connections, missed flights, busy weeks, and quiet nights apart.',
    tag: 'True',
  },
  {
    id: 'light',
    lead: 'You are my softest light from ',
    accent: 'miles away',
    note: 'Like warm sunlight spilling onto a quiet shelf, even the thought of you softens the hardest days I go through.',
    tag: 'Light',
  },
  {
    id: 'letters',
    lead: 'A thousand letters, only one ',
    accent: 'name',
    note: 'If I spent a lifetime painting your portrait out of love letters, I still would not run out of reasons to keep writing "I love you, mi vida."',
    tag: 'Forever',
  },
  {
    id: 'only-one',
    lead: 'So many miles. Only one ',
    accent: 'mi vida',
    note: 'In all the languages spoken across this wide earth, you are still the only heart I ever want to come home to.',
    tag: 'Always',
  },
];

export const SWIRL_INTRO_DURATION = 6.1;
export const TOTAL_STORY_DURATION = 29.1;

// Choreographed cinematic camera reel (snappy full-screen letter assembly into feature spotlights)
export const STORY_SCENES: StoryScene[] = [
  {
    id: 'storm',
    startSec: 0.25,
    endSec: 2.4,
    focusX: 0.5,
    focusY: 0.48,
    zoom: 1.0,
    spotlightRadius: 0.0,
    spotlightAlpha: 0.0,
    lead: 'A screen full of love letters ',
    accent: 'for you',
    showCaption: true,
  },
  {
    id: 'assembling',
    startSec: 2.4,
    endSec: 5.8,
    focusX: 0.5,
    focusY: 0.48,
    zoom: 1.0,
    spotlightRadius: 0.0,
    spotlightAlpha: 0.0,
    lead: 'Every single letter finding its place in ',
    accent: 'you',
    showCaption: true,
  },
  {
    id: 'reveal',
    startSec: 5.8,
    endSec: 9.5,
    focusX: 0.5,
    focusY: 0.48,
    zoom: 1.0,
    spotlightRadius: 0.0,
    spotlightAlpha: 0.0,
    lead: '...until it became ',
    accent: 'mi vida',
    showCaption: true,
  },
  {
    id: 'eyes',
    startSec: 9.5,
    endSec: 13.5,
    focusX: 0.635,
    focusY: 0.295,
    zoom: 2.35,
    spotlightRadius: 0.21,
    spotlightAlpha: 0.92,
    lead: 'Across every mile, I love your ',
    accent: 'eyes',
    showCaption: true,
  },
  {
    id: 'smile',
    startSec: 13.5,
    endSec: 17.3,
    focusX: 0.635,
    focusY: 0.54,
    zoom: 2.48,
    spotlightRadius: 0.2,
    spotlightAlpha: 0.92,
    lead: 'Through every screen, I love your ',
    accent: 'smile',
    showCaption: true,
  },
  {
    id: 'flower',
    startSec: 17.3,
    endSec: 21.1,
    focusX: 0.39,
    focusY: 0.22,
    zoom: 2.35,
    spotlightRadius: 0.19,
    spotlightAlpha: 0.92,
    lead: 'Every little thing reminds me of ',
    accent: 'you',
    showCaption: true,
  },
  {
    id: 'distance',
    startSec: 21.1,
    endSec: 25.1,
    focusX: 0.57,
    focusY: 0.39,
    zoom: 1.48,
    spotlightRadius: 0.3,
    spotlightAlpha: 0.8,
    lead: 'No distance can fade how much I ',
    accent: 'love you',
    showCaption: true,
  },
  {
    id: 'finale',
    startSec: 25.1,
    endSec: 29.1,
    focusX: 0.5,
    focusY: 0.49,
    zoom: 1.0,
    spotlightRadius: 0.0,
    spotlightAlpha: 0.0,
    lead: 'So many miles. Only one ',
    accent: 'mi vida',
    showCaption: true,
  },
];

// Per-portrait landmark overrides so spotlight zooms hit eyes, lips & details accurately
export const STORY_FOCUS_BY_TEXT_MODE: Record<
  TextLayerMode,
  Partial<Record<string, { focusX: number; focusY: number; spotlightRadius?: number }>>
> = {
  mivida: {},
  languages: {
    eyes: { focusX: 0.6, focusY: 0.29 },
    smile: { focusX: 0.57, focusY: 0.52 },
    flower: { focusX: 0.37, focusY: 0.41, spotlightRadius: 0.2 },
    distance: { focusX: 0.55, focusY: 0.38 },
  },
  quotes: {
    eyes: { focusX: 0.625, focusY: 0.34 },
    smile: { focusX: 0.64, focusY: 0.58 },
    flower: { focusX: 0.59, focusY: 0.42, spotlightRadius: 0.22 },
    distance: { focusX: 0.62, focusY: 0.44 },
  },
};
