import { safeStorageGet, safeStorageSet } from '../security/PrivacyManager';

export type CarPaintId = 'crimson' | 'ember' | 'carbon' | 'bone';
export type CarWheelId = 'aero' | 'mesh' | 'turbine';
export type CarInteriorId = 'carbon' | 'leather' | 'alcantara' | 'nappa' | 'mix';

export interface CarBuildConfig {
  paintIndex: number;    // 0..3
  wheelIndex: number;    // 0..2
  interiorIndex: number; // 0..4
}

export interface CarPaintDef {
  id: CarPaintId;
  num: string;
  name: string;
  dot: string;
  stage: string;
  hex3D: number;
  sideUrl: string;
  topUrl: string;
}

export interface CarWheelDef {
  id: CarWheelId;
  num: string;
  name: string;
  subtitle: string;
  hubX: number;
  hubY: number;
}

export interface CarInteriorDef {
  id: CarInteriorId;
  num: string;
  line1: string;
  line2: string;
  fullName: string;
  url: string;
  seatHex: number;
  accentHex: number;
}

export function higgsProxy(rawUrl: string, width: number): string {
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(rawUrl)}&w=${width}&q=85`;
}

export const CAR_WHEEL_SHEET_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062442_a369c22f-07bd-424c-9224-afc99d191f94.png';

export const CAR_PAINTS: CarPaintDef[] = [
  {
    id: 'crimson',
    num: '01',
    name: 'Crimson',
    dot: '#b3171d',
    stage: '#1a0809',
    hex3D: 0xb3171d,
    sideUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062437_2a8444f8-f6f6-4207-8a98-89a8abfe8f20.png',
    topUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062439_5628c6a1-be6d-4042-9ca3-4f1740da7b18.png'
  },
  {
    id: 'ember',
    num: '02',
    name: 'Ember',
    dot: '#5a2a1e',
    stage: '#1c0e08',
    hex3D: 0xb84b1e,
    sideUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062536_f2ef62ae-678c-4bbe-8709-72a2b92d65c3.png',
    topUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062540_a7c18593-44fc-4826-bdd9-86bdebb7ad04.png'
  },
  {
    id: 'carbon',
    num: '03',
    name: 'Carbon',
    dot: '#3a3838',
    stage: '#111214',
    hex3D: 0x333235,
    sideUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062537_5960ed82-0103-42e9-b21f-70447b19c036.png',
    topUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062541_875bfe39-024f-403d-82c6-c86fe4100f11.png'
  },
  {
    id: 'bone',
    num: '04',
    name: 'Bone',
    dot: '#b2aba3',
    stage: '#27231f',
    hex3D: 0xded9d0,
    sideUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062538_dc38f3f7-adb0-4614-844f-1db89777eb04.png',
    topUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062543_baee512f-6629-4405-a392-60c2748f8b08.png'
  }
];

export const CAR_WHEELS: CarWheelDef[] = [
  { id: 'aero', num: '01', name: 'Aero Spoke', subtitle: 'Forged Alloy', hubX: 477, hubY: 545 },
  { id: 'mesh', num: '02', name: 'Track Mesh', subtitle: 'Forged Alloy', hubX: 1343, hubY: 535 },
  { id: 'turbine', num: '03', name: 'Turbine', subtitle: 'Forged Alloy', hubX: 2200, hubY: 525 }
];

export const CAR_INTERIORS: CarInteriorDef[] = [
  {
    id: 'carbon',
    num: '01',
    line1: 'Carbon Fibre',
    line2: 'Racing Buckets',
    fullName: 'Carbon Fibre Racing Buckets',
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062440_a0501d36-5f4e-4989-a442-0e135e3a190c.png',
    seatHex: 0x17181b,
    accentHex: 0xc42a2a
  },
  {
    id: 'leather',
    num: '02',
    line1: 'Leather',
    line2: 'Sport Seats',
    fullName: 'Leather Sport Seats',
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062544_3b1ec3d5-5f77-4a44-b066-60c164b2b966.png',
    seatHex: 0x1e1d20,
    accentHex: 0x454246
  },
  {
    id: 'alcantara',
    num: '03',
    line1: 'Alcantara',
    line2: 'Track Package',
    fullName: 'Alcantara Track Package',
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062546_1bcd073a-21dc-4136-8987-3b376b5aa645.png',
    seatHex: 0x26272c,
    accentHex: 0xd93030
  },
  {
    id: 'nappa',
    num: '04',
    line1: 'Nappa Leather',
    line2: 'Luxury Seats',
    fullName: 'Nappa Leather Luxury Seats',
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062625_5d775aee-fd95-44ed-9bb3-0bcf480e6b33.png',
    seatHex: 0x221d1c,
    accentHex: 0x5c4f4b
  },
  {
    id: 'mix',
    num: '05',
    line1: 'Leather + Alcantara',
    line2: 'Performance Trim',
    fullName: 'Leather + Alcantara Performance Trim',
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062627_143b26f2-346a-4e17-8b67-9cfb8f01bcd0.png',
    seatHex: 0x1f2024,
    accentHex: 0x9ca3af
  }
];

export const DEFAULT_CAR_CONFIG: CarBuildConfig = {
  paintIndex: 0,
  wheelIndex: 0,
  interiorIndex: 0
};

export const CAR_CONFIG_STORAGE_KEY = 'garden_city_car_config_v1';

export function saveCarConfig(cfg: CarBuildConfig): void {
  safeStorageSet(CAR_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
}

export function loadCarConfig(): CarBuildConfig {
  try {
    const raw = safeStorageGet(CAR_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAR_CONFIG };
    const p = JSON.parse(raw) as Partial<CarBuildConfig>;
    return {
      paintIndex: typeof p.paintIndex === 'number' && p.paintIndex >= 0 && p.paintIndex < CAR_PAINTS.length ? Math.floor(p.paintIndex) : 0,
      wheelIndex: typeof p.wheelIndex === 'number' && p.wheelIndex >= 0 && p.wheelIndex < CAR_WHEELS.length ? Math.floor(p.wheelIndex) : 0,
      interiorIndex: typeof p.interiorIndex === 'number' && p.interiorIndex >= 0 && p.interiorIndex < CAR_INTERIORS.length ? Math.floor(p.interiorIndex) : 0
    };
  } catch {
    return { ...DEFAULT_CAR_CONFIG };
  }
}
