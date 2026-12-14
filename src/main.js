import './style.css';
import { THEMES, QUALITY_PRESETS } from './config/themes.js';
import { Experience } from './scene/Experience.js';
import { PhotoStore } from './storage/PhotoStore.js';
import { TreeShare } from './storage/TreeShare.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { HandController } from './interaction/HandController.js';
import { BlessingFinale } from './ui/BlessingFinale.js';
import { MobileLandscape } from './ui/MobileLandscape.js';
import { PwaInstaller } from './ui/PwaInstaller.js';
import { Controls } from './ui/Controls.js';

/** 主入口（<200 行）：模块装配 + 主渲染循环 + 首帧后音频解锁 */
async function bootstrap() {
  const canvas = document.getElementById('scene-canvas');
  const fallbackEl = document.getElementById('webgl-fallback');
  const blessing = new BlessingFinale();
  const sound = new SoundEngine();
  const photoStore = new PhotoStore();
  const share = new TreeShare();

  let experience = null;
  let controls = null;
  try {
    experience = new Experience(canvas, {
      onBlessingTrigger: (theme) => blessing.reveal(theme),
      onThemeChange: (theme, idx) => { blessing.setTheme(theme); controls?.syncTheme(idx); },
      onMorphChange: (isNebula) => controls?.syncMorph(isNebula),
      onQualityChange: (preset) => controls?.syncQuality(preset),
      onQualityAutoDowngrade: (preset) => {
        controls?.syncQuality(preset);
        controls?.toast(`检测到帧率波动，已自动切换为「${preset.label}」画质`);
      },
      onPhotoFocus: (rec) => controls?.syncPhotoFocus(rec),
      onSparkClick: () => sound.playSparkChime(),
      onContextLost: () => controls?.toast('图形上下文临时中断，正在恢复…'),
      onContextRestored: () => controls?.toast('星河渲染已恢复'),
    });
  } catch (err) {
    console.error('[GalaxyTree] 初始化失败:', err);
    fallbackEl.classList.remove('hidden');
    return;
  }

  const urlTheme = new URLSearchParams(window.location.search).get('theme');
  const initThemeIdx = THEMES.findIndex((t) => t.id === urlTheme);
  if (initThemeIdx > 0) experience.setTheme(initThemeIdx);
  blessing.setTheme(experience.getCurrentTheme());

  const runFireworks = (skipCountdown = false) => {
    const bData = blessing.getData();
    const finaleText = bData.to && bData.to !== '给特别的你' ? `${bData.to} 圣诞快乐` : 'MERRY CHRISTMAS';
    const started = experience.photoFireworks.startShow({
      photos: photoStore.getPhotos(),
      camera: experience.camera,
      sparkBurst: experience.sparkBurst,
      paletteVecs: experience.blendedTheme.palette,
      soundEngine: sound,
      finaleText,
      skipCountdown,
      onStageText: (txt) => {
        if (txt) {
          controls.syncGestureUI({ visible: true, text: txt, active: handController.active, showVideo: handController.active });
        } else if (!handController.active) {
          controls.syncGestureUI({ visible: false, active: false });
        }
      },
    });
    if (!started) controls.toast('烟花秀正在夜空中绽放，请稍候…');
  };

  const handController = new HandController(document.getElementById('gesture-video'), {
    onStatus: (text, progress) => controls.syncGestureUI({ visible: true, text, progress, showVideo: handController.active, active: handController.active }),
    onEnabled: (enabled) => controls.syncGestureUI({ visible: enabled, text: enabled ? '手势识别已开启' : '', showVideo: enabled, active: enabled }),
    onFallback: (msg) => { controls.syncGestureUI({ visible: false, active: false }); controls.toast(msg, 3400); },
    onGather: () => experience.setMorphTarget(0),
    onScatter: () => experience.setMorphTarget(1),
    onPinchGrab: () => {
      const card = experience.photoWall.grabNearestToCamera(experience.camera);
      if (card) controls.syncPhotoFocus(card.record);
    },
    onOrbit: (delta) => experience.applyGestureOrbit(delta),
    onZoom: (zoomVal) => experience.applyGestureOrbit(0, zoomVal),
    onCountdownStep: (num, text) => {
      sound.playCountdownTick(num === 1);
      controls.syncGestureUI({ visible: true, text, showVideo: true, active: true });
    },
    onFireworkSequence: () => runFireworks(true),
  });

  controls = new Controls({
    onThemeSelect: (idx) => controls.toast(`切换主题 · ${experience.setTheme(idx).name}`),
    onToggleMorph: () => experience.toggleMorph(),
    onStartFireworks: () => runFireworks(false),
    onToggleGesture: () => handController.toggle(),
    onToggleMusic: () => controls.syncMusic(sound.toggleMusic(), sound.getCurrentTrack()),
    onClosePhotoFocus: () => { experience.photoWall.clearFocus(); controls.syncPhotoFocus(null); },
    onUploadPhotos: async (files) => {
      const { added, skipped } = await photoStore.addFiles(files);
      experience.setPhotos(photoStore.getPhotos());
      if (added.length) {
        controls.toast(`已规范化并载入 ${added.length} 张照片${skipped ? `（超出上限跳过 ${skipped} 张）` : ''}`);
        controls.openPhotosModal();
      }
    },
    onDeletePhoto: async (id) => { await photoStore.removePhoto(id); experience.setPhotos(photoStore.getPhotos()); },
    onClearPhotos: async () => { await photoStore.clearAllUserPhotos(); experience.setPhotos(photoStore.getPhotos()); controls.toast('已恢复默认星河记忆卡'); },
    onTogglePhotoRing: () => experience.photoWall.setVisible(!experience.photoWall.visibleRing),
    getPhotoState: () => ({ photos: photoStore.getPhotos(), hasUserPhotos: photoStore.hasUserPhotos(), ringVisible: experience.photoWall.visibleRing }),
    onComposePoster: async () => share.composePoster({ sceneCanvas: experience.captureSnapshot(), ...blessing.getData(), theme: experience.getCurrentTheme() }),
    onDownloadPoster: async (dataUrl) => {
      const info = await share.downloadPoster(dataUrl);
      controls.toast(`海报已保存（${info?.location || '1080×1440'}）`);
    },
    onNativeShare: async (res) => {
      const ok = await share.nativeShare({ blob: res.blob, dataUrl: res.dataUrl, title: '星河粒子圣诞树', text: blessing.getData().wish, url: res.shareUrl });
      if (!ok) { await share.downloadPoster(res.dataUrl); controls.toast('已为您保存海报，可在相册或文件管理中转发'); }
    },
    getSettingsState: () => ({ qualityKey: experience.qualityKey, trackIndex: sound.trackIndex, musicPlaying: sound.isPlaying, blessing: blessing.getData() }),
    onQualitySelect: (key) => { experience.setQuality(key, true); controls.toast(`已锁定「${QUALITY_PRESETS[key].label}」画质`); },
    onTrackSelect: (idx) => { const tr = sound.selectTrack(idx); controls.syncMusic(true, tr); controls.toast(`正在播放 · ${tr.name}`); },
    onUpdateBlessing: (data) => blessing.updateContent(data, experience.getCurrentTheme()),
  });

  const landscape = new MobileLandscape(document.getElementById('btn-landscape'), (m) => controls.toast(m));
  const pwaInstaller = new PwaInstaller(document.getElementById('btn-install'), controls);
  controls.syncQuality(QUALITY_PRESETS[experience.qualityKey]);
  experience.setPhotos(await photoStore.init());

  // 首帧后监听首次交互起播音乐（兼容 iOS 与微信浏览器）
  let firstFrameDone = false;
  const startAudioOnInteract = () => {
    if (!sound.isPlaying && firstFrameDone) {
      sound.startMusic();
      controls.syncMusic(true, sound.getCurrentTrack());
    }
  };
  window.addEventListener('pointerdown', startAudioOnInteract, { once: true, passive: true });
  window.addEventListener('touchstart', startAudioOnInteract, { once: true, passive: true });

  let lastTime = performance.now();
  const tick = (now) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    experience.update(dt);
    firstFrameDone = true;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  window.addEventListener('beforeunload', () => {
    landscape.dispose();
    pwaInstaller.dispose();
    controls.dispose();
    handController.dispose();
    sound.dispose();
    experience.dispose();
  });
}

bootstrap();
