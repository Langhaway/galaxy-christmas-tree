/**
 * 星河圣诞夜 v3 · 电影级 HDR 主题调色板、松枝分层树参数、画质预设与手势参数
 */

export const TREE_CONFIG = {
  height: 9.6,
  radius: 3.95,
  baseY: -4.95,
  boughTiers: 11, // 11 层真实阶梯状下垂松枝冠层（告别单调圆锥）
  arms: 5,
  turns: 1.65,
  angleJitter: 0.42,
  verticalJitter: 0.22,
  tasselRatio: 0.11,
  tasselAmp: 0.16,

  // 主池总数：高画质 particleRatio=0.50 时 L1+L3 55,000 颗，全场景 ~8 万颗
  masterTreeCount: 110000,
  masterBaseCount: 24000,
  masterAuraCount: 18000,
  heartParticleCount: 2600,
  snowCount: 1200,
  ornamentCount: 78,

  // 15.6 秒电影级叙事入场时间轴（对应 noel.js 逐行代码）
  cinematicDuration: 15.6,
  introDuration: 15.6,
  blessingDelay: 13.0,
  cameraStartZ: 24.5,
  cameraEndZ: 20.4,
  cameraFov: 41.5,
  cameraY: 0.45,
  morphDamping: 3.4,
  themeTransitionDuration: 1.5,
  maxPhotos: 25,
  fireworkSamplesPerPhoto: 600,
};

export const QUALITY_PRESETS = {
  low: {
    key: 'low',
    label: '流畅',
    particleRatio: 0.18,
    maxDpr: 1.0,
    maxDim: 1280,
    pointSizeScale: 1.24,
    snowRatio: 0.5,
    fireworkScale: 0.62,
  },
  medium: {
    key: 'medium',
    label: '标准',
    particleRatio: 0.34,
    maxDpr: 1.5,
    maxDim: 1920,
    pointSizeScale: 1.10,
    snowRatio: 0.78,
    fireworkScale: 0.84,
  },
  high: {
    key: 'high',
    label: '高清',
    particleRatio: 0.50,
    maxDpr: 2.0,
    maxDim: 2560,
    pointSizeScale: 1.0,
    snowRatio: 1.0,
    fireworkScale: 1.0,
  },
};

export const QUALITY_ORDER = ['low', 'medium', 'high'];

export const GESTURE_CONFIG = {
  fistExtensionRatio: 1.5,
  openExtensionRatio: 1.7,
  pinchRatio: 0.35,
  minHandSize: 0.02,
  stableFrames: 4,
  cooldownFrames: 30,
  countdownStepTimeoutMs: 4500,
};

/**
 * 四套电影级 HDR 主题（默认首发「樱粉星夜」复刻视频 1/2 纯黑高对比粉白浪漫美学）：
 * - palette[5]: [主光, 主色, 高光, 阴影, 星芒]（HDR 分量 1.2 ~ 4.0）
 * - starBody / starCore: 树顶爱心/五角星本体与炽白核
 * - skyBase / skyGlow / floorHaze: 极黑深空、中心微晕、地面星尘反射雾
 * - ribbonColor: 5.5 圈发光螺旋丝带主色
 */
export const THEMES = [
  {
    id: 'sakura-noel',
    name: '樱粉星夜',
    swatch: 'linear-gradient(135deg, #fff0f6 0%, #ff8fc1 55%, #160715 100%)',
    palette: [
      [2.85, 1.48, 2.05], // 主光：樱花粉金
      [2.15, 0.92, 1.52], // 主色：蔷薇霓粉
      [3.65, 3.15, 3.45], // 高光：银白粉霜（松枝尖端高光）
      [0.62, 0.24, 0.52], // 阴影：深梅暗部（造枝叶明暗纵深）
      [3.25, 2.35, 2.65], // 星芒：香槟粉白
    ],
    starBody: [3.25, 1.85, 2.45],
    starCore: [9.5, 8.2, 9.0],
    skyBase: [0.004, 0.003, 0.009], // 极黑深空高对比
    skyGlow: [0.095, 0.032, 0.082],
    floorHaze: [0.22, 0.08, 0.16],
    ribbonColor: [3.25, 1.58, 2.28],
    textColor: '#ffe4f0',
    accentCss: '#ff96c5',
    ornamentColors: {
      gold: 0xf9d3a8,
      champagne: 0xffe6f0,
      crimson: 0xe8488a,
      giftGreen: 0x3b1a36,
    },
    defaultSub: '世上本没有圣诞老人，所有的礼物和惊喜都来自于爱你的人。',
  },
  {
    id: 'galaxy-gold',
    name: '星河金韵',
    swatch: 'linear-gradient(135deg, #ffe9b8 0%, #e0a64b 55%, #121a38 100%)',
    palette: [
      [2.45, 1.92, 0.98],
      [1.82, 1.28, 0.62],
      [3.35, 2.92, 2.05],
      [0.42, 0.52, 0.96],
      [2.95, 1.72, 1.32],
    ],
    starBody: [2.95, 2.25, 1.15],
    starCore: [9.5, 8.6, 6.8],
    skyBase: [0.006, 0.009, 0.022],
    skyGlow: [0.082, 0.105, 0.205],
    floorHaze: [0.18, 0.13, 0.08],
    ribbonColor: [2.85, 2.18, 1.12],
    textColor: '#ffe7bc',
    accentCss: '#f3c16f',
    ornamentColors: {
      gold: 0xf4c76b,
      champagne: 0xfbe5c0,
      crimson: 0xc93b5b,
      giftGreen: 0x164a38,
    },
    defaultSub: '愿这一夜的星河与初雪，都落在你温柔的梦里。',
  },
  {
    id: 'aurora-emerald',
    name: '极光翡翠',
    swatch: 'linear-gradient(135deg, #9bffdf 0%, #24c68e 55%, #071926 100%)',
    palette: [
      [0.95, 2.55, 1.78],
      [0.52, 1.78, 1.42],
      [2.65, 3.45, 2.95],
      [0.24, 0.56, 0.98],
      [2.75, 2.25, 1.18],
    ],
    starBody: [2.65, 2.45, 1.55],
    starCore: [8.8, 9.4, 8.2],
    skyBase: [0.005, 0.014, 0.024],
    skyGlow: [0.038, 0.155, 0.175],
    floorHaze: [0.06, 0.17, 0.16],
    ribbonColor: [1.15, 2.85, 2.15],
    textColor: '#d2fff0',
    accentCss: '#57e3b3',
    ornamentColors: {
      gold: 0xeed07d,
      champagne: 0xcff7ea,
      crimson: 0xd94b6b,
      giftGreen: 0x0d5c48,
    },
    defaultSub: '在北境极光落下的瞬间，把最亮的一颗星送给你。',
  },
  {
    id: 'frost-sapphire',
    name: '冰晶幻蓝',
    swatch: 'linear-gradient(135deg, #d7f2ff 0%, #58a6ff 55%, #081028 100%)',
    palette: [
      [1.18, 2.02, 3.25],
      [0.72, 1.38, 2.42],
      [2.95, 3.35, 3.95],
      [0.28, 0.42, 0.98],
      [2.75, 2.42, 1.75],
    ],
    starBody: [2.25, 2.75, 3.45],
    starCore: [8.4, 9.1, 9.8],
    skyBase: [0.005, 0.010, 0.028],
    skyGlow: [0.055, 0.115, 0.245],
    floorHaze: [0.07, 0.12, 0.22],
    ribbonColor: [1.45, 2.35, 3.45],
    textColor: '#dcf3ff',
    accentCss: '#7cc4ff',
    ornamentColors: {
      gold: 0xead7a8,
      champagne: 0xdcf0ff,
      crimson: 0xb8466e,
      giftGreen: 0x16425b,
    },
    defaultSub: '万千冰晶折射星河，愿新岁清澈明朗、顺遂安康。',
  },
];

export function detectInitialQuality() {
  const isMobile = /Android|iPhone|iPad|iPod|MicroMessenger/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (isMobile) {
    return cores <= 4 || mem <= 3 ? 'low' : 'medium';
  }
  return cores >= 6 && mem >= 8 ? 'high' : 'medium';
}
