import { AnimalId } from '../../types/game';

export interface AnimalPalette {
  body: number;
  belly: number;
  accent: number;
  secondary: number;
  cheek: number;
  fartPrimary: string;
  fartSecondary: string;
}

export interface AnimalProfile {
  id: AnimalId;
  name: string;
  nickname: string;
  emoji: string;
  tagline: string;
  cardColor: string;
  palette: AnimalPalette;
}

export const ANIMAL_PROFILES: Record<AnimalId, AnimalProfile> = {
  penguin: {
    id: 'penguin',
    name: '噗噗企鹅',
    nickname: '泳圈圆滚滚',
    emoji: '🐧',
    tagline: '蓝莓软胶肚皮，自带薄荷糖救生圈',
    cardColor: '#38bdf8',
    palette: {
      body: 0x264b8c,
      belly: 0xfff8f0,
      accent: 0xff8a2b,
      secondary: 0x3ef2c6,
      cheek: 0xff6b9d,
      fartPrimary: '#6ee7b7',
      fartSecondary: '#a7f3d0',
    },
  },
  polar_bear: {
    id: 'polar_bear',
    name: '软糖白熊',
    nickname: '草莓围巾团',
    emoji: '🐻‍❄️',
    tagline: '奶霜软胶手感，憋屁脸红像大福',
    cardColor: '#fb7185',
    palette: {
      body: 0xfff7f2,
      belly: 0xffe4ec,
      accent: 0xff476f,
      secondary: 0xffc857,
      cheek: 0xff5c8a,
      fartPrimary: '#f9a8d4',
      fartSecondary: '#fde68a',
    },
  },
  seal: {
    id: 'seal',
    name: '麻薯海豹',
    nickname: '头顶小黄鸭',
    emoji: '🦭',
    tagline: '薰衣草果冻肚腩，Q弹不怕撞墙',
    cardColor: '#a78bfa',
    palette: {
      body: 0x8ea7f2,
      belly: 0xf4f7ff,
      accent: 0xffd13b,
      secondary: 0xff7eb6,
      cheek: 0xff78a8,
      fartPrimary: '#7dd3fc',
      fartSecondary: '#c4b5fd',
    },
  },
  rubber_duck: {
    id: 'rubber_duck',
    name: '呆萌小鸭',
    nickname: '潜水镜嘎嘎',
    emoji: '🐥',
    tagline: '芒果糖软胶暴走，排气自带泡泡光',
    cardColor: '#fbbf24',
    palette: {
      body: 0xffcf26,
      belly: 0xfff4b8,
      accent: 0xff6b35,
      secondary: 0x2de1fc,
      cheek: 0xff6289,
      fartPrimary: '#bef264',
      fartSecondary: '#fef08a',
    },
  },
};

export const ANIMAL_LIST: readonly AnimalProfile[] = [
  ANIMAL_PROFILES.penguin,
  ANIMAL_PROFILES.polar_bear,
  ANIMAL_PROFILES.seal,
  ANIMAL_PROFILES.rubber_duck,
];
