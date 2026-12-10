import * as THREE from 'three/webgpu';
import { texture, uniform, uv, vec4 } from 'three/tsl';

const SIZE = 3;
const SPACING = 2;

// Reconstruct the surface from a tiny patch of the city as it was actually drawn.
export function visiblePaintSurface(pixels, view) {
  const { width, height, column, row, bottomFirst, clearDepth, depthIsClip, inverseViewProjection, sight, range } = view;
  const positions = [];
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const sampleRow = bottomFirst ? 1 - y : 1 + y;
    const depth = pixels[4 * (sampleRow * SIZE + 1 + x)];
    if (!Number.isFinite(depth) || Math.abs(depth - clearDepth) < 1e-6) {
      positions.push(null);
      continue;
    }
    const u = (column + x * SPACING + 0.5) / width;
    const v = (row + y * SPACING + 0.5) / height;
    positions.push(new THREE.Vector3(u * 2 - 1, 1 - v * 2, depthIsClip ? depth : depth * 2 - 1)
      .applyMatrix4(inverseViewProjection));
  }

  const center = positions[4];
  if (!center || center.distanceTo(sight.origin) > range + 0.12) return null;
  const tangent = (a, b) => {
    const before = positions[a]?.clone().sub(center).negate();
    const after = positions[b]?.clone().sub(center);
    if (!before) return after;
    if (!after) return before;
    return before.lengthSq() < after.lengthSq() ? before : after;
  };
  const horizontal = tangent(3, 5), vertical = tangent(1, 7);
  let normal = null;
  // At a silhouette, a sample on the other side can be metres away.
  const limit = Math.max(0.10, center.distanceTo(sight.origin) * 0.035);
  if (horizontal?.length() < limit && vertical?.length() < limit) {
    normal = horizontal.cross(vertical).normalize();
    if (normal.lengthSq() < 0.5) normal = null;
  }
  if (normal && normal.dot(sight.direction) > 0) normal.negate();
  const projected = normal && sight.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center), new THREE.Vector3());
  const position = projected && projected.distanceTo(center) < limit ? projected : center;
  return { position, normal, distance: position.distanceTo(sight.origin) };
}

export function createPaintSurfaceReader(renderer, depthTexture) {
  // The bundled WebGL path needs this extension for a floating-point color target.
  if (renderer.backend.isWebGLBackend && !renderer.backend.extensions.has('EXT_color_buffer_float')) return null;

  const target = new THREE.RenderTarget(SIZE, SIZE, { type: THREE.FloatType, depthBuffer: false, samples: 0 });
  const centerUV = uniform(new THREE.Vector2());
  const spanUV = uniform(new THREE.Vector2());
  const material = new THREE.NodeMaterial({ depthTest: false, depthWrite: false });
  const sampleUV = centerUV.add(uv().sub(0.5).mul(spanUV));
  material.fragmentNode = vec4(texture(depthTexture, sampleUV).r, 0, 0, 1);
  const quad = new THREE.QuadMesh(material);

  return {
    async sample(camera, sight, range) {
      const { width, height } = depthTexture.image;
      if (width < 7 || height < 7) return undefined;
      const column = Math.floor(width / 2), row = Math.floor(height / 2);
      centerUV.value.set((column + 0.5) / width, (row + 0.5) / height);
      spanUV.value.set(SIZE * SPACING / width, SIZE * SPACING / height);
      const view = {
        width, height, column, row, sight, range,
        inverseViewProjection: new THREE.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse),
        bottomFirst: renderer.backend.isWebGLBackend,
        depthIsClip: camera.reversedDepth || camera.coordinateSystem === THREE.WebGPUCoordinateSystem,
        clearDepth: camera.reversedDepth ? 0 : 1,
      };
      const previousTarget = renderer.getRenderTarget();
      const previousMRT = renderer.getMRT();
      try {
        renderer.setMRT(null);
        renderer.setRenderTarget(target);
        quad.render(renderer);
      } finally {
        renderer.setRenderTarget(previousTarget);
        renderer.setMRT(previousMRT);
      }
      const pixels = await renderer.readRenderTargetPixelsAsync(target, 0, 0, SIZE, SIZE);
      if (!(pixels instanceof Float32Array) || pixels.length !== SIZE * SIZE * 4
          || pixels[4 * Math.floor(SIZE * SIZE / 2) + 3] < 0.99) return undefined;
      return visiblePaintSurface(pixels, view);
    },
    dispose() {
      target.dispose();
      material.dispose();
    },
  };
}
