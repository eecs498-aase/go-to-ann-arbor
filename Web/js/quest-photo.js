import * as THREE from 'three/webgpu';

export function createArbPhotoTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fffbec';
  ctx.fillRect(0, 0, 192, 160);
  ctx.fillStyle = '#a5d5e2';
  ctx.fillRect(12, 12, 168, 112);
  ctx.fillStyle = '#658c49';
  ctx.beginPath();
  ctx.moveTo(12, 80);
  ctx.quadraticCurveTo(56, 28, 101, 65);
  ctx.quadraticCurveTo(146, 35, 180, 69);
  ctx.lineTo(180, 124);
  ctx.lineTo(12, 124);
  ctx.fill();
  ctx.fillStyle = '#365a3e';
  ctx.beginPath();
  ctx.moveTo(12, 96);
  ctx.quadraticCurveTo(54, 72, 93, 99);
  ctx.quadraticCurveTo(140, 72, 180, 84);
  ctx.lineTo(180, 124);
  ctx.lineTo(12, 124);
  ctx.fill();
  ctx.fillStyle = '#c4a478';
  ctx.beginPath();
  ctx.moveTo(69, 124);
  ctx.quadraticCurveTo(98, 104, 126, 92);
  ctx.quadraticCurveTo(112, 109, 109, 124);
  ctx.fill();
  ctx.fillStyle = '#00274c';
  ctx.font = '700 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NICHOLS ARBORETUM', 96, 147);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function setQuestMarkerImage(marker, diamondTexture, photoTexture, showPhoto) {
  const texture = showPhoto ? photoTexture : diamondTexture;
  if (marker.material.map === texture) return;
  marker.material.map = texture;
  marker.material.needsUpdate = true;
  marker.scale.set(2.4, showPhoto ? 2 : 2.4, 1);
}
