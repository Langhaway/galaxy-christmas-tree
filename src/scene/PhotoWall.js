import * as THREE from 'three';

/**
 * 照片圆环画廊（最多 25 张）：
 * - 沿树周圆环排布，始终面向相机，柔和上下浮动
 * - 支持点击或手势捏合将照片平滑推到镜头前细看，再次点击或返回复位
 * - 贴图严格使用 SRGBColorSpace，切换/销毁时彻底释放 GPU 资源
 */

export class PhotoWall {
  constructor() {
    this.group = new THREE.Group();
    this.cards = [];
    this.focusedCard = null;
    this.visibleRing = true;
    this.accentColor = new THREE.Color(0xf3c16f);

    this._frameGeo = new THREE.PlaneGeometry(1.16, 1.42);
    this._photoGeo = new THREE.PlaneGeometry(1.04, 1.24);
    this._targetPos = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
  }

  setAccentColor(colorVec3) {
    this.accentColor.setRGB(
      Math.min(colorVec3.x * 0.52, 1.0),
      Math.min(colorVec3.y * 0.52, 1.0),
      Math.min(colorVec3.z * 0.52, 1.0)
    );
    for (const c of this.cards) {
      c.frameMat.color.copy(this.accentColor);
    }
  }

  setPhotos(photoRecords) {
    this.clearFocus();
    this._disposeCards();

    const list = (photoRecords || []).slice(0, 25);
    const total = list.length;
    if (!total) return;

    const loader = new THREE.TextureLoader();

    list.forEach((rec, i) => {
      const cardGroup = new THREE.Group();
      const angle = (i / total) * Math.PI * 2;
      const ringRadius = total > 12 ? 6.5 + (i % 2) * 0.85 : 5.95;
      const baseY = -1.6 + Math.sin(i * 1.45) * 1.55 + (i % 3 - 1) * 0.45;

      const frameMat = new THREE.MeshBasicMaterial({
        color: this.accentColor.clone(),
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const frameMesh = new THREE.Mesh(this._frameGeo, frameMat);
      frameMesh.position.z = -0.015;
      frameMesh.renderOrder = 3;

      const tex = loader.load(rec.dataUrl, (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.generateMipmaps = true;
        loaded.minFilter = THREE.LinearMipmapLinearFilter;
        // 按原图宽高比动态适配画框比例
        const iw = loaded.image?.width || 4;
        const ih = loaded.image?.height || 5;
        const aspect = THREE.MathUtils.clamp(iw / ih, 0.65, 1.55);
        const h = 1.24;
        const w = h * aspect;
        photoMesh.scale.set(w / 1.04, 1.0, 1);
        frameMesh.scale.set((w + 0.12) / 1.16, 1.0, 1);
      });
      tex.colorSpace = THREE.SRGBColorSpace;

      const photoMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const photoMesh = new THREE.Mesh(this._photoGeo, photoMat);
      photoMesh.renderOrder = 4;

      cardGroup.add(frameMesh, photoMesh);
      cardGroup.position.set(Math.cos(angle) * ringRadius, baseY, Math.sin(angle) * ringRadius);
      cardGroup.userData.cardIndex = i;

      this.group.add(cardGroup);
      this.cards.push({
        group: cardGroup,
        photoMesh,
        frameMesh,
        photoMat,
        frameMat,
        texture: tex,
        record: rec,
        angle,
        ringRadius,
        baseY,
        phase: i * 0.87,
        currentScale: 1.0,
      });
    });
  }

  /**
   * 射线点击检测：返回命中的照片卡片或 null
   */
  pickAtNDC(ndcVec2, camera) {
    if (!this.cards.length || !this.group.visible) return null;
    this._raycaster.setFromCamera(ndcVec2, camera);
    const meshes = this.cards.map((c) => c.photoMesh);
    const hits = this._raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const hitMesh = hits[0].object;
    return this.cards.find((c) => c.photoMesh === hitMesh) || null;
  }

  /**
   * 手势捏合：抓取距离屏幕中心/相机最近的一张照片
   */
  grabNearestToCamera(camera) {
    if (!this.cards.length) return null;
    if (this.focusedCard) return this.focusedCard;
    let best = null;
    let bestDist = Infinity;
    for (const c of this.cards) {
      const d = c.group.position.distanceTo(camera.position);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    if (best) this.focusCard(best);
    return best;
  }

  focusCard(card) {
    this.focusedCard = card;
  }

  clearFocus() {
    this.focusedCard = null;
  }

  setVisible(flag) {
    this.visibleRing = flag;
    if (!flag) this.clearFocus();
  }

  update(elapsed, dt, intro, morph, camera) {
    const show = this.visibleRing && intro > 0.55;
    this.group.visible = show;
    if (!show) return;

    const fadeIn = THREE.MathUtils.smoothstep(intro, 0.55, 0.98);
    const damp = 1.0 - Math.exp(-dt * 5.8);
    const ringOrbit = elapsed * 0.085;
    // 星云态画廊微微外扩，视野更通透
    const morphExpand = 1.0 + morph * 0.42;

    camera.getWorldDirection(this._camDir);

    for (const c of this.cards) {
      const isFocused = this.focusedCard === c;
      if (isFocused) {
        // 推到镜头正前方 4.6 单位处
        this._targetPos.copy(camera.position).addScaledVector(this._camDir, 4.65);
        c.group.position.lerp(this._targetPos, damp);
        c.currentScale += (1.72 - c.currentScale) * damp;
        c.photoMat.opacity += (1.0 - c.photoMat.opacity) * damp;
        c.frameMat.opacity += (0.78 - c.frameMat.opacity) * damp;
      } else {
        const a = c.angle + ringOrbit;
        const r = c.ringRadius * morphExpand;
        const bob = Math.sin(elapsed * 1.15 + c.phase) * 0.24;
        this._targetPos.set(Math.cos(a) * r, c.baseY + bob, Math.sin(a) * r);
        c.group.position.lerp(this._targetPos, damp);

        const dimOther = this.focusedCard ? 0.28 : 0.94;
        c.currentScale += ((this.focusedCard ? 0.85 : 1.0) * fadeIn - c.currentScale) * damp;
        c.photoMat.opacity += (dimOther * fadeIn - c.photoMat.opacity) * damp;
        c.frameMat.opacity += ((this.focusedCard ? 0.14 : 0.42) * fadeIn - c.frameMat.opacity) * damp;
      }

      c.group.scale.setScalar(Math.max(0.01, c.currentScale));
      c.group.lookAt(camera.position);
    }
  }

  _disposeCards() {
    for (const c of this.cards) {
      this.group.remove(c.group);
      c.photoMat.dispose();
      c.frameMat.dispose();
      c.texture.dispose();
    }
    this.cards = [];
  }

  dispose() {
    this._disposeCards();
    this._frameGeo.dispose();
    this._photoGeo.dispose();
  }
}
