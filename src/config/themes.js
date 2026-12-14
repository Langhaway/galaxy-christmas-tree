/**
 * 星河圣诞树 · 主题调色板（HDR 1.2~4.0）、画质三档预设与全局核心参数
 */

export const TREE_CONFIG = {
  height: 9.4,
  radius: 3.7,
  baseY: -4.85,
  arms: 4,
  turns: 1.55,
  angleJitter: 0.5,
  verticalJitter: 0.26,
  tasselRatio: 0.08,
  tasselAmp: 0.12,

  // 主池总数：高画质 particleRatio=0.50 时 L1+L3 恰好 50,000 颗，全场景 ~7.3 万颗；低画质 ~2.3 万颗
  masterTreeCount: 100000,
  masterBaseCount: 24000,
  masterAuraCount: 18000,
  snowCount: 1200,
  ornamentCount: 78, // 球 + 礼盒 + 拐杖糖 >= 74 个 InstancedMesh

  introDuration: 6.2,
  blessingDelay: 4.4,
  cameraStartZ: 30.0,
  cameraEndZ: 20.2,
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
    particleRatio: 0.16,
    maxDpr: 1.0,
    maxDim: 1280,
    pointSizeScale: 1.24,
    snowRatio: 0.5,
    fireworkScale: 0.6,
  },
  medium: {
    key: 'medium',
    label: '标准',
    particleRatio: 0.30,
    maxDpr: 1.5,
    maxDim: 1920,
    pointSizeScale: 1.10,
    snowRatio: 0.78,
    fireworkScale: 0.82,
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
 * 四套 HDR 主题，每套均定义 7+ 组场景联动颜色：
 * - palette[5]: [主光, 主色, 高光, 阴影, 星芒]（HDR 分量 1.2 ~ 4.0）
 * - starBody / starCore: 树顶星本体与星核（星核允许到 6~9.5，靠 ACESFilmic 压出炽白金辉）
 * - skyBase / skyGlow / floorHaze: 天空底色、中心星云晕、地面柔雾
 * - ribbonColor: L2 螺旋丝带主色
 * - textColor: 底部祝福语与 UI 点缀色
 * - ornamentPalette: L7 金属球/礼盒着色方案
 */
export const THEMES = [
  {
    id: 'galaxy-gold',
    name: '星河金韵',
    swatch: 'linear-gradient(135deg, #ffe9b8 0%, #e0a64b 55%, #1d2952 100%)',
    palette: [
      [2.35, 1.85, 0.96], // 主光：香槟金
      [1.82, 1.32, 0.68], // 主色：暖琥珀金
      [3.15, 2.72, 1.88], // 高光：星辰白金
      [0.62, 0.76, 1.38], // 阴影：深海蓝星尘
      [2.85, 1.65, 1.32], // 星芒：玫瑰金点缀
    ],
    starBody: [2.95, 2.25, 1.15],
    starCore: [9.5, 8.6, 6.8],
    skyBase: [0.014, 0.020, 0.052],
    skyGlow: [0.095, 0.135, 0.255],
    floorHaze: [0.16, 0.13, 0.09],
    ribbonColor: [2.55, 1.98, 1.05],
    textColor: '#ffe7bc',
    accentCss: '#f3c16f',
    ornamentColors: {
      gold: 0xf4c76b,
      champagne: 0xfbe5c0,
      crimson: 0xc93b5b,
      giftGreen: 0x164a38,
    },
    defaultSub: '愿这一夜的星河与初雪，都落在你温柔的梦里',
  },
  {
    id: 'aurora-emerald',
    name: '极光翡翠',
    swatch: 'linear-gradient(135deg, #9bffdf 0%, #24c68e 55%, #0a1f33 100%)',
    palette: [
      [0.95, 2.45, 1.72], // 主光：极光翠绿
      [0.62, 1.88, 1.55], // 主色：冰湖青翠
      [2.55, 3.35, 2.85], // 高光：冰晶白青
      [0.45, 0.85, 1.58], // 阴影：北极深蓝
      [2.55, 2.18, 1.18], // 星芒：暖金灯珠
    ],
    starBody: [2.65, 2.45, 1.55],
    starCore: [8.8, 9.4, 8.2],
    skyBase: [0.010, 0.028, 0.044],
    skyGlow: [0.045, 0.195, 0.215],
    floorHaze: [0.07, 0.18, 0.17],
    ribbonColor: [1.15, 2.75, 2.05],
    textColor: '#d2fff0',
    accentCss: '#57e3b3',
    ornamentColors: {
      gold: 0xeed07d,
      champagne: 0xcff7ea,
      crimson: 0xd94b6b,
      giftGreen: 0x0d5c48,
    },
    defaultSub: '在北境极光落下的瞬间，把最亮的一颗星送给你',
  },
  {
    id: 'sakura-rose',
    name: '樱雪绯红',
    swatch: 'linear-gradient(135deg, #ffd1e2 0%, #e46c97 55%, #261233 100%)',
    palette: [
      [2.65, 1.32, 1.78], // 主光：樱绯粉金
      [2.05, 0.96, 1.48], // 主色：蔷薇暖粉
      [3.35, 2.68, 2.92], // 高光：珍珠白樱
      [0.88, 0.58, 1.42], // 阴影：暮紫星云
      [2.95, 2.25, 1.42], // 星芒：香槟暖金
    ],
    starBody: [3.10, 2.15, 2.05],
    starCore: [9.4, 8.1, 8.6],
    skyBase: [0.028, 0.012, 0.042],
    skyGlow: [0.195, 0.075, 0.165],
    floorHaze: [0.19, 0.09, 0.15],
    ribbonColor: [2.85, 1.55, 2.05],
    textColor: '#ffd9e8',
    accentCss: '#f38db5',
    ornamentColors: {
      gold: 0xf7cf9c,
      champagne: 0xffe4ec,
      crimson: 0xd6366c,
      giftGreen: 0x224c44,
    },
    defaultSub: '冬夜漫长，但有樱色星光与你并肩看雪',
  },
  {
    id: 'frost-sapphire',
    name: '冰晶幻蓝',
    swatch: 'linear-gradient(135deg, #d7f2ff 0%, #58a6ff 55%, #0b1638 100%)',
    palette: [
      [1.18, 1.98, 3.18], // 主光：冰晶蓝钻
      [0.82, 1.45, 2.45], // 主色：星海钴蓝
      [2.85, 3.25, 3.85], // 高光：极寒银白
      [0.52, 0.68, 1.52], // 阴影：深空靛蓝
      [2.65, 2.35, 1.65], // 星芒：流金微光
    ],
    starBody: [2.25, 2.75, 3.45],
    starCore: [8.4, 9.1, 9.8],
    skyBase: [0.008, 0.018, 0.056],
    skyGlow: [0.068, 0.145, 0.305],
    floorHaze: [0.08, 0.13, 0.24],
    ribbonColor: [1.45, 2.35, 3.45],
    textColor: '#dcf3ff',
    accentCss: '#7cc4ff',
    ornamentColors: {
      gold: 0xead7a8,
      champagne: 0xdcf0ff,
      crimson: 0xb8466e,
      giftGreen: 0x16425b,
    },
    defaultSub: '万千冰晶折射星河，愿新岁清澈明朗、顺遂安康',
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
