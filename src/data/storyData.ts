export type HeroId = 'thoran' | 'agni';

export type ScreenId = 'menu' | 'comic' | 'select' | 'transition' | 'game';

export interface ComicOverlay {
  narration?: string;
  bubbles: {
    speaker: string;
    text: string;
    variant?: 'default' | 'ai' | 'boss';
    position: 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center';
  }[];
}

export interface ComicPage {
  index: number;
  caption: string;
  alt: string;
  src: string;
  kind: 'artwork' | 'distress' | 'showdown';
  overlay?: ComicOverlay;
}

export interface HeroAbility {
  key: string;
  label: string;
}

export interface HeroProfile {
  id: HeroId;
  name: string;
  roleBadge: string;
  description: string;
  abilities: HeroAbility[];
  portraitSrc: string;
  portraitAlt: string;
  gauntletSrc?: string;
  gauntletAlt?: string;
  imageOverlayLabel?: string;
  accentColorClass: string;
}

/**
 * Googleusercontent /aida/ URLs default to =s512 (512px max) when unsuffixed.
 * Appending =s0 requests the full original unscaled image resolution.
 */
export function toFullResUrl(url: string): string {
  if (url.includes('googleusercontent.com/aida/') && !url.includes('=')) {
    return `${url}=s0`;
  }
  return url;
}

export const MENU_BG_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrCM7yRAej6KMv6kB_vEgB5Y8sis0w280nVYkr1LjB6TEdKSctjGimc-Jsus4UmFRGE6uAUrl562V6oz83MJbtaRptDwGK8TThKZjs8SEQCaAmCAXmKBn4s3eFvDZr8K7ZI6IdugGzSpPRtk0kue4yC1Sj7pQnEIOdjtssbrAtLMif6HfIOrsKQx0SaBWRMZiZhUlIq-kkw44j9w0uVw5kiFjce75LKRAIkhTRrmF-g0Py6dMf0';

export const THORAN_PORTRAIT_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrCgxbcxhU6q7QRVo1WefuuuJ6L26ksQDgwangXBP3VRaVsn-ehdKMjvT0eSj3R2b8laWwEHtQ066LOfhIbiTQsv2y2xp34UWUEK7YP06nuiTRONujcqD28gMw1HqKCk7ShlnpuFEpLo6dbKtMYBvyu27TQC1zHDg8BIzk6bFV8m1WSks8Cfn1x_m9ebDY1q1ViXqjV1y_RPjEHhEvRF0z6lqDlLN2pLOLeS0V3tI7I8hcuvY1NM5KLojUvGbdMi';

export const THORAN_GAUNTLET_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrDQXPTGYIFvHTipRIJ3glxdZIO7ocKk3JS4tZ8awEXIolhJksZn5PvxqotIzS3zA2oBneR_OH6dbnx2pRYBK3nHAaouCZbmfd7vy4FKZ6Q_eWAkp-iMnMNLgBE_Q7IU614ZscrpWYDefuzw2WaGuoXisLuj16ggeBg3JEd2EVepdJi_kk1FWr7nfclXjv-Q6h7ujppBGfe_CuV42UqYaWiWqoc5XJkoQ2ubQz0zyL4j8BZXogOD5iKXPoZ_LEwT';

export const AGNI_GAUNTLET_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrBlns7AsxmlUhbJ_0a6jlZg5ktLSofUfAZXJ4MG-1ODJBAeHNYqiXIReioK1QFyPuSCLNGUFpuOPWIqQGR2K2an69XwApRhE8EXSXIFTinnOSJAkP0x0KRNOXWKEeogBbtIQOWvczAQFbzOf7MmryyGFaIgITUL-ljNFnvRzSonX7j1yaieqrp7TjgKkFvpEWv6BlAv3qjYkFC9lPqJv3YYyVFPs7BttHPGXU96f0CLZj9fYLJZf9Wm5FeyyQ';

export const COMIC_PAGES: ComicPage[] = [
  {
    index: 0,
    caption: 'Page 1 • Christmas Eve — The North Pole',
    alt: 'Christmas Eve at the North Pole workshop with Santa Claus and elves preparing presents',
    src: '/assets/comic/page-1.jpg',
    kind: 'artwork',
  },
  {
    index: 1,
    caption: 'Page 2 • The Unveiling',
    alt: 'Santa Claus unveils the SANTA-GPT machine to the elves',
    src: '/assets/comic/page-2.jpg',
    kind: 'artwork',
  },
  {
    index: 2,
    caption: 'Page 3 • The Instruction',
    alt: 'SANTA-GPT misinterprets Santa instructions and produces millions of socks',
    src: '/assets/comic/page-3.jpg',
    kind: 'artwork',
  },
  {
    index: 3,
    caption: 'Page 4 • The Disaster Begins!',
    alt: 'Mutating wool socks come alive and overrun the North Pole factory',
    src: '/assets/comic/page-4.jpg',
    kind: 'artwork',
  },
  {
    index: 4,
    caption: 'Page 5 • The Chaos Spreads!',
    alt: 'Sock monsters invade the village as Santa sends the distress signal to Thoran and Irumbu Man',
    src: '/assets/comic/page-5.jpg',
    kind: 'artwork',
  },
  {
    index: 5,
    caption: 'Page 6 • The Distress Call!',
    alt: 'Thoran and Irumbu Man answer Santa Claus distress call and arrive above the village',
    src: '/assets/comic/page-6.jpg',
    kind: 'artwork',
  },
  {
    index: 6,
    caption: 'Page 7 • The Heroic Bickering & Hero Select',
    alt: 'Thoran and Irumbu Man bicker before Santa tells them to save the village',
    src: '/assets/comic/page-7.jpg',
    kind: 'artwork',
  },
];

export const HEROES: HeroProfile[] = [
  {
    id: 'thoran',
    name: 'THORAN',
    roleBadge: 'THUNDER WARRIOR',
    description:
      'Wielder of an ancient silver-and-dark-metal enchanted hammer crackling with blue-white storm lightning.',
    abilities: [
      { key: 'L-Click:', label: 'Hammer Strike' },
      { key: 'R-Click:', label: 'Mjolnir Throw' },
      { key: 'F:', label: 'Mjolnir Flight' },
    ],
    portraitSrc: THORAN_PORTRAIT_URL,
    portraitAlt: 'Thoran the Thunder Warrior in ancient silver and dark-metal armor',
    gauntletSrc: THORAN_GAUNTLET_URL,
    gauntletAlt: "Close-up of Thoran's gauntlet gripping his enchanted lightning hammer",
    accentColorClass: 'text-dark-primary',
  },
  {
    id: 'agni',
    name: 'IRUMBU MAN',
    roleBadge: 'ARMORED SENTINEL',
    description:
      'Futuristic crimson, bronze, and gold armored defender powered by a radiant energy core and palm repulsors.',
    abilities: [
      { key: 'L-Click:', label: 'Energy Blast' },
      { key: 'R-Click:', label: 'Solar Salvo' },
      { key: 'F:', label: 'Thruster Flight' },
    ],
    portraitSrc: AGNI_GAUNTLET_URL,
    portraitAlt: "Close-up of Irumbu Man's red, bronze, and gold armored gauntlet with glowing energy core",
    imageOverlayLabel: 'SOLAR-CORE GAUNTLET MK.IV',
    accentColorClass: 'text-dark-tertiary',
  },
];

export interface HudSnapshot {
  level: 1 | 2;
  hp: number;
  maxHp: number;
  energy: number;
  specialReady: boolean;
  stamina: number;
  sprinting: boolean;
  dashing: boolean;
  dashCooldownRatio: number; // 1 = ready, 0 = just used
  flightFuel: number;
  reserveFlightBattery: number; // 100 = ready, 0 = spent (Irimbu Man extra battery)
  weakenedTimer: number; // seconds left on reduced attack power
  flying: boolean;
  descending: boolean;
  presentsCollected: number;
  totalPresents: number;
  kills: number;
  targetKills: number;
  bossSpawned: boolean;
  bossDefeated: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossAttackLabel: string;
  nearPresent: boolean;
  objective: string;
}

export interface DialogueMessage {
  speaker: string;
  text: string;
  id: number;
}

export type GameOverlayState = 'none' | 'paused' | 'victory' | 'defeat';
