import './style.css';
import { THEMES, QUALITY_PRESETS } from './config/themes.js';
import { Experience } from './scene/Experience.js';
import { ParlorRoom } from './scene/ParlorRoom.js';
import { PhotoStore } from './storage/PhotoStore.js';
import { TreeShare } from './storage/TreeShare.js';
import { downloadSingleFileGift } from './storage/GiftExporter.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { HandController } from './interaction/HandController.js';
import { BlessingFinale } from './ui/BlessingFinale.js';
import { CodeOverlay } from './ui/CodeOverlay.js';
import { OpeningLetter } from './ui/OpeningLetter.js';
import { MobileLandscape } from './ui/MobileLandscape.js';
import { PwaInstaller } from './ui/PwaInstaller.js';
import { Controls } from './ui/Controls.js';

/** 主入口（<200 行）：串联 第1幕羊皮纸信封 → 第2幕电影级粒子松树 & noel.js → 第3幕温暖壁炉客厅 */
async function bootstrap() {
  const canvas = document.getElementById('scene-canvas');
  const fallbackEl = document.getElementById('webgl-fallback');
  const blessing = new BlessingFinale();
  const codeOverlay = new CodeOverlay();
  const sound = new SoundEngine();
  const photoStore = new PhotoStore();
  const share = new TreeShare();

  const giftExtra = {
    fireworkLine: '往后的每一场雪，都想和你一起看。',
    frameTitle: '2026 · 我们的平安夜',
    countdownDate: '2026-12-25',
  };
  const getGiftData = () => ({ ...blessing.getData(), ...giftExtra });

  let experience = null;
  let controls = null;
  let parlor = null;

  try {
    experience = new Experience(canvas, {
      onThemeChange: (theme, idx) => { blessing.setTheme(theme); controls?.syncTheme(idx); },
      onMorphChange: (isNebula) => controls?.syncMorph(isNebula),
      onQualityChange: (preset) => controls?.syncQuality(preset),
      onQualityAutoDowngrade: (preset) => {
        controls?.syncQuality(preset);
        controls?.toast(`帧率波动，已自动切为「${preset.label}」画质`);
      },
      onPhotoFocus: (rec) => controls?.syncPhotoFocus(rec),
      onSparkClick: () => sound.playSparkChime(),
      onOrbBurst: () => sound.playFireworkBoom(),
      onCinematicStage: (stage) => {
        codeOverlay.setStage(stage);
        if (stage === 1 || stage === 5 || stage === 6) sound.playSparkChime();
        if (stage === 6) blessing.reveal(experience.getCurrentTheme());
      },
      onCinematicComplete: () => codeOverlay.onCinematicComplete(),
      onContextLost: () => controls?.toast('图形上下文中断，正在恢复…'),
      onContextRestored: () => controls?.toast('星河渲染已恢复'),
    });
  } catch (err) {
    console.error('[GalaxyTree] 初始化失败:', err);
    fallbackEl.classList.remove('hidden');
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const initThemeIdx = THEMES.findIndex((t) => t.id === params.get('theme'));
  if (initThemeIdx >= 0) experience.setTheme(initThemeIdx);
  blessing.setTheme(experience.getCurrentTheme());
  codeOverlay.syncLetterContent(getGiftData());

  const ensureAudioPlaying = () => {
    if (!sound.isPlaying) {
      sound.startMusic();
      controls.syncMusic(true, sound.getCurrentTrack());
    }
  };

  const enterParlor = () => {
    ensureAudioPlaying();
    experience.setPaused(true);
    parlor.setCustomData(getGiftData());
    parlor.setPhotos(photoStore.getPhotos());
    parlor.show();
  };

  const leaveParlor = () => {
    parlor.hide();
    experience.setPaused(false);
    experience.resize();
  };

  parlor = new ParlorRoom(document.getElementById('parlor-layer'), {
    onBackToGalaxy: leaveParlor,
    onOpenGiftBuilder: () => controls.openSettingsModal(),
    onFireworkSound: () => sound.playFireworkBoom(),
    onSparkSound: () => sound.playSparkChime(),
    onNotify: (msg, dur) => controls.toast(msg, dur),
  });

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
        if (txt) controls.syncGestureUI({ visible: true, text: txt, active: handController.active, showVideo: handController.active });
        else if (!handController.active) controls.syncGestureUI({ visible: false, active: false });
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
      if (!experience.photoWall.visibleRing) experience.photoWall.setVisible(true);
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

  const replayCinematic = () => {
    leaveParlor();
    codeOverlay.reset();
    experience.startCinematic();
  };

  controls = new Controls({
    onThemeSelect: (idx) => controls.toast(`切换主题 · ${experience.setTheme(idx).name}`),
    onOpenParlor: enterParlor,
    onToggleMorph: () => experience.toggleMorph(),
    onToggleTopper: () => {
      const m = experience.tree.toggleTopperMode();
      controls.syncTopper(m);
      controls.toast(m === 'heart' ? '树顶已切换 · 发光粒子爱心 ♥' : '树顶已切换 · 3D 挤出五角星 ★');
    },
    onStartFireworks: () => runFireworks(false),
    onToggleGesture: () => handController.toggle(),
    onToggleMusic: () => controls.syncMusic(sound.toggleMusic(), sound.getCurrentTrack()),
    onSkipCinematic: () => { experience.skipCinematic(); codeOverlay.showAllImmediate(); blessing.reveal(experience.getCurrentTheme(), true); },
    onReplayCinematic: replayCinematic,
    onToggleCodeOverlay: () => codeOverlay.setEnabled(!codeOverlay.enabled),
    onToggleOrnaments: () => { experience.tree.ornamentsEnabled = !experience.tree.ornamentsEnabled; },
    onClosePhotoFocus: () => { experience.photoWall.clearFocus(); controls.syncPhotoFocus(null); },
    onUploadPhotos: async (files) => {
      const { added, skipped } = await photoStore.addFiles(files);
      const all = photoStore.getPhotos();
      experience.setPhotos(all);
      parlor.setPhotos(all);
      if (added.length) {
        controls.toast(`已规范化载入 ${added.length} 张照片${skipped ? `（跳过 ${skipped} 张）` : ''}`);
        controls.openPhotosModal();
      }
    },
    onDeletePhoto: async (id) => { await photoStore.removePhoto(id); const all = photoStore.getPhotos(); experience.setPhotos(all); parlor.setPhotos(all); },
    onClearPhotos: async () => { await photoStore.clearAllUserPhotos(); const all = photoStore.getPhotos(); experience.setPhotos(all); parlor.setPhotos(all); controls.toast('已恢复默认记忆卡'); },
    onTogglePhotoRing: () => experience.photoWall.setVisible(!experience.photoWall.visibleRing),
    getPhotoState: () => ({ photos: photoStore.getPhotos(), hasUserPhotos: photoStore.hasUserPhotos(), ringVisible: experience.photoWall.visibleRing }),
    onComposePoster: async () => share.composePoster({ sceneCanvas: experience.captureSnapshot(), ...blessing.getData(), theme: experience.getCurrentTheme() }),
    onDownloadPoster: async (dataUrl) => { const info = await share.downloadPoster(dataUrl); controls.toast(`海报已保存（${info?.location || '1080×1440'}）`); },
    onExportSingleHtml: () => {
      downloadSingleFileGift({ ...getGiftData(), themeId: experience.getCurrentTheme().id, photos: photoStore.getPhotos() });
      controls.toast('已导出独立单文件 HTML 礼物，可直接发给 TA 打开');
    },
    onNativeShare: async (res) => {
      const ok = await share.nativeShare({ blob: res.blob, dataUrl: res.dataUrl, title: '星河圣诞夜', text: blessing.getData().wish, url: res.shareUrl });
      if (!ok) { await share.downloadPoster(res.dataUrl); controls.toast('已保存海报，可在相册转发'); }
    },
    getSettingsState: () => ({
      qualityKey: experience.qualityKey,
      trackIndex: sound.trackIndex,
      musicPlaying: sound.isPlaying,
      codeVisible: codeOverlay.enabled,
      ornamentsEnabled: experience.tree.ornamentsEnabled,
      gift: getGiftData(),
    }),
    onQualitySelect: (key) => { experience.setQuality(key, true); controls.toast(`已锁定「${QUALITY_PRESETS[key].label}」画质`); },
    onTrackSelect: (idx) => { const tr = sound.selectTrack(idx); controls.syncMusic(true, tr); controls.toast(`正在播放 · ${tr.name}`); },
    onUpdateBlessing: (data) => {
      if (data.fireworkLine) giftExtra.fireworkLine = data.fireworkLine;
      if (data.countdownDate) giftExtra.countdownDate = data.countdownDate;
      blessing.updateContent(data, experience.getCurrentTheme());
      codeOverlay.syncLetterContent(getGiftData());
      parlor.setCustomData(getGiftData());
    },
  });

  const landscape = new MobileLandscape(document.getElementById('btn-landscape'), (m) => controls.toast(m));
  const pwaInstaller = new PwaInstaller(document.getElementById('btn-install'), controls);
  controls.syncQuality(QUALITY_PRESETS[experience.qualityKey]);
  controls.syncTopper(experience.tree.topperMode);

  const photos = await photoStore.init();
  experience.setPhotos(photos);
  parlor.setPhotos(photos);
  parlor.setCustomData(getGiftData());

  // 第 1 幕：开场羊皮纸圣诞信封（支持 ?skipIntro=1 直达成品）
  const openingLetter = new OpeningLetter(document.getElementById('opening-letter'), {
    onEnterGalaxy: () => { ensureAudioPlaying(); replayCinematic(); },
    onEnterParlor: () => { experience.skipCinematic(); codeOverlay.showAllImmediate(); blessing.reveal(experience.getCurrentTheme(), true); enterParlor(); },
  });

  if (params.get('skipIntro') === '1' || experience.reducedMotion) {
    experience.skipCinematic();
    codeOverlay.showAllImmediate();
    blessing.reveal(experience.getCurrentTheme(), true);
  } else {
    openingLetter.show(getGiftData());
  }

  let lastTime = performance.now();
  const tick = (now) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    experience.update(dt);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  window.addEventListener('beforeunload', () => {
    landscape.dispose(); pwaInstaller.dispose(); controls.dispose();
    handController.dispose(); sound.dispose(); parlor.dispose(); experience.dispose();
  });
}

bootstrap();
