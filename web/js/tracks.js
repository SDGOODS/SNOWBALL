// 雪地痕迹：雪球滚过的地方压出一串浅蓝色印子（InstancedMesh，一次 draw call）
import * as THREE from './three.module.js';

const MAX = 260;

function trackTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  // 软边椭圆：中间实、边缘渐隐，看起来像被压实的雪
  const grd = g.createRadialGradient(64, 32, 2, 64, 32, 60);
  grd.addColorStop(0, 'rgba(120,146,182,0.95)');
  grd.addColorStop(0.55, 'rgba(126,152,188,0.55)');
  grd.addColorStop(1, 'rgba(150,176,210,0)');
  g.save();
  g.translate(0, 0);
  g.scale(1, 0.5);
  g.fillStyle = grd;
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.fill();
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTracks(scene) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    map: trackTexture(),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);

  const dummy = new THREE.Object3D();
  // 先全部缩到 0（=不显示）
  dummy.position.set(0, -999, 0);
  dummy.scale.setScalar(0.0001);
  dummy.updateMatrix();
  for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, dummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;

  let cursor = 0;

  return {
    /** 在 (x,z) 压一个印子；angle 是行进方向（弧度），w 横向、l 纵向 */
    stamp(x, y, z, angle, w, l) {
      dummy.position.set(x, y + 0.035, z);
      dummy.rotation.set(-Math.PI / 2, 0, -angle);
      dummy.scale.set(w, l, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(cursor, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      cursor = (cursor + 1) % MAX;
    },
    clear() {
      dummy.position.set(0, -999, 0);
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      cursor = 0;
    },
  };
}
