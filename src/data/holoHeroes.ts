import {
  AGNI_GAUNTLET_URL,
  THORAN_GAUNTLET_URL,
  THORAN_PORTRAIT_URL,
  type HeroId,
} from './storyData';

export interface HoloHeroConfig {
  id: HeroId;
  name: string;
  role: string;
  shortSub: string;
  desc: string;
  theme: 'cyan' | 'amber';
  weaponName: string;
  charImg: string;
  charFallbackImg: string;
  avatarImg: string;
  avatarFallbackImg: string;
  weaponImg: string;
  weaponFallbackImg: string;
  primaryHex: number;
  secondaryHex: number;
  accentCss: string;
  accentBrightCss: string;
  glowRgba: string;
  glowCore: string;
  glowMid: string;
  abilities: [string, string][];
  stats: [string, string][];
  flyLabel: string;
  hoverHint: string;
  windupStatus: string;
}

export const HOLO_HEROES: Record<HeroId, HoloHeroConfig> = {
  thoran: {
    id: 'thoran',
    name: 'THORAN',
    role: 'THUNDER WARRIOR',
    shortSub: 'Thunder Warrior • Storm-Mallet',
    desc: 'Wielder of an ancient silver-and-dark-metal enchanted hammer crackling with blue-white storm lightning.',
    theme: 'cyan',
    weaponName: 'STORM-MALLET',
    charImg:
      'https://lh3.googleusercontent.com/aida/ALJJyrBzhUS9j41JtVAfICIHUkp6npOA2W33FN7MqA6XTeDQibTaUSPBs7KAR4ESYMTB_uIaEzql-nnirP3TOgutBgyQJSkR9gQzGBH1TqV2bviJx-eoTYp-AwK_C3392qZaFmsrdRStIhqZj5BvPL1Yamc92BGQutYimHnPivXDjPn5nrKDI3n3ku9KTrTmC6bs4POgiCdAesDYN2iGMKh827Y1MXrN-OmqKdM-19D1OcBdB7xpaQ2tYrKB-bdx4WETUQUz',
    charFallbackImg: THORAN_PORTRAIT_URL,
    avatarImg:
      'https://lh3.googleusercontent.com/aida/ALJJyrBgRNHo3s3DklQLI2UlKdN1FSBHSPPZtlY-tzU_mbY0SQpt-lzvJM_p7iOp0otyRO2epvarYZKO-HW8GzlLHUG4pf_IdIoTbKQklGe_Nwgf81xKDSz7bhgUbUopw89EzR_8uiS_quRDeOSl12r2eQlteVrP4dMDM1yoAUbrrcYq7U9ssOV69MkD7rpn5nZ119b5oxzcxZVEOo8apj0lWDyhfuymHxcRRXlUhau0TctbgZY-EZLl39xUILUq5oGXmwo_',
    avatarFallbackImg: THORAN_PORTRAIT_URL,
    weaponImg: '/assets/ui/storm-mallet.png',
    weaponFallbackImg: THORAN_GAUNTLET_URL,
    primaryHex: 0x4deeea,
    secondaryHex: 0x38bdf8,
    accentCss: '#4deeea',
    accentBrightCss: '#7df9ff',
    glowRgba: 'rgba(77, 238, 234, 0.48)',
    glowCore: 'rgba(77, 238, 234, 0.44)',
    glowMid: 'rgba(25, 115, 175, 0.22)',
    abilities: [
      ['L-CLICK', 'Hammer Strike'],
      ['R-CLICK', 'Mjolnir Throw'],
      ['KEY [F]', 'Mjolnir Flight'],
    ],
    stats: [
      ['ARMOR CLASS', 'Norse Silverplate'],
      ['PRIMARY WEAPON', 'Uru Storm-Mallet'],
      ['MOBILITY', 'Storm-Ascent'],
    ],
    flyLabel: 'Mjolnir Fly',
    hoverHint: 'THROWING STANCE',
    windupStatus: 'STANCE: MJOLNIR LIFTED • READY TO THROW',
  },
  agni: {
    id: 'agni',
    name: 'IRUMBU MAN',
    role: 'ARMORED SENTINEL',
    shortSub: 'Armored Sentinel • Ember-Core',
    desc: 'Futuristic crimson, bronze, and gold armored defender powered by a radiant energy core and palm repulsors.',
    theme: 'amber',
    weaponName: 'EMBER-CORE GAUNTLET',
    charImg:
      'https://lh3.googleusercontent.com/aida/ALJJyrC9nJlFwKDr8BwAaY9LcJezz-8bIlmstZaeT1ooJ1u_5LmlyRZiqb5KFK3npRSFTko3XwSdvPNuwydQ41Spm_qPzSdeDzLgLvoA3Qbn9OtWip_FShnRRYc6x53pKtLKh2BrwIJeYd8MBxh8bfgsQN3Jm-KS0SIpPECJsw5unIvEU8GgwkWsvs0ZT2Xc7WMSa6X9vnUtUYZCXY10yxDr0PLJ5yh8my_7F_ToB7CAhlwPFu7_Sv0NjuoEEhIXSgC94uwtHDCQ',
    charFallbackImg: AGNI_GAUNTLET_URL,
    avatarImg:
      'https://lh3.googleusercontent.com/aida/ALJJyrC9nJlFwKDr8BwAaY9LcJezz-8bIlmstZaeT1ooJ1u_5LmlyRZiqb5KFK3npRSFTko3XwSdvPNuwydQ41Spm_qPzSdeDzLgLvoA3Qbn9OtWip_FShnRRYc6x53pKtLKh2BrwIJeYd8MBxh8bfgsQN3Jm-KS0SIpPECJsw5unIvEU8GgwkWsvs0ZT2Xc7WMSa6X9vnUtUYZCXY10yxDr0PLJ5yh8my_7F_ToB7CAhlwPFu7_Sv0NjuoEEhIXSgC94uwtHDCQ',
    avatarFallbackImg: AGNI_GAUNTLET_URL,
    weaponImg:
      'https://lh3.googleusercontent.com/aida/ALJJyrDH74VIRwC0XwDQj2A_c_NpdAcDj45sSsBh_pqmay98R5IYojahTX9Kqy0lGj_QRNRHXaOakMQWpzZcZfkrvnfdZ3qlZZD_h-kxcSiuKddo7_BqAj7tcny3bUWdpzPfe-gZfFg09yi76c4yha4NtcgKloUr8Kb1HaKJSzu-IPNQ930Ozh1WaweAWHTcnavlSc8cQii-9nign3RWsUcS_56qpdqv5FdidpxsmhDCbH2Ha6xO1dQOBSmd6ek4La-6FT6WPg',
    weaponFallbackImg: AGNI_GAUNTLET_URL,
    primaryHex: 0xfbbf24,
    secondaryHex: 0xf97316,
    accentCss: '#fbbf24',
    accentBrightCss: '#fde68a',
    glowRgba: 'rgba(251, 191, 36, 0.45)',
    glowCore: 'rgba(251, 191, 36, 0.42)',
    glowMid: 'rgba(220, 68, 30, 0.22)',
    abilities: [
      ['L-CLICK', 'Energy Blast'],
      ['R-CLICK', 'Solar Salvo'],
      ['KEY [F]', 'Thruster Flight'],
    ],
    stats: [
      ['ARMOR CLASS', 'Crimson-Gold Exo'],
      ['PRIMARY WEAPON', 'Ember-Core Gauntlet'],
      ['MOBILITY', 'Repulsor Thrusters'],
    ],
    flyLabel: 'Thruster Fly',
    hoverHint: 'AIM GAUNTLET',
    windupStatus: 'STANCE: PALM REPULSOR AIMED • CHARGING FIREBALL',
  },
};

export const HOLO_HERO_LIST: HoloHeroConfig[] = [HOLO_HEROES.thoran, HOLO_HEROES.agni];
