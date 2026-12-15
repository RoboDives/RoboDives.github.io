// Small CPU rasterizer for the tabletop when the browser cannot create a WebGL context.
// The camera stays outside the model. The shadow map covers the 1.8 m workspace.
function makeFallbackRenderer(THREE, canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const view = new THREE.Matrix4(), normals = new THREE.Matrix3();
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), half = new THREE.Vector3();
  const light = new THREE.Vector3(.5, -.5, 1).normalize();
  const buffers = new WeakMap(), textures = new WeakMap(), meshes = [];
  const side = 448, shadow = new Float32Array(side * side);
  // Roll off bright highlights so the white arm stays distinct from its backdrop.
  const gamma = Uint8Array.from({ length: 4096 }, (_, i) => {
    const linear = i / 2048;
    const x = linear < .72 ? linear : .95 - .23 * Math.exp((.72 - linear) / .23);
    return Math.round(255 * (x < .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055));
  });
  let width, height, image, depth;

  function setSize(w, h) {
    width = canvas.width = Math.max(1, Math.round(w));
    height = canvas.height = Math.max(1, Math.round(h));
    image = ctx.createImageData(width, height);
    depth = new Float32Array(width * height);
  }

  // Cache procedural tabletop textures in linear RGB for the lighting pass.
  function textureOf(map) {
    if (!map || !map.image || !map.image.getContext) return null;
    if (!textures.has(map)) {
      const { width: w, height: h } = map.image;
      const pixels = map.image.getContext('2d').getImageData(0, 0, w, h).data;
      const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
      textures.set(map, { w, h, pixels, linear });
    }
    return textures.get(map);
  }

  // Vertex layout: shadow xy and height, camera xy and inverse distance,
  // diffuse rgb, specular highlight, texture uv and key light contribution.
  const stride = 13;
  function project(mesh, camera) {
    const { position, color, uv } = mesh.geometry.attributes;
    if (!position) return;
    if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
    if (!buffers.has(mesh)) buffers.set(mesh, new Float32Array(position.count * stride));
    const v = buffers.get(mesh), m = view.elements;
    normals.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0, j = 0; i < position.count; i++, j += stride) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const { x, y, z } = point;
      v[j] = (x - .5 * z + .8) * side / 1.8;
      v[j + 1] = (y + .5 * z + .65) * side / 1.8;
      v[j + 2] = z;
      const inv = 1 / (m[3]*x + m[7]*y + m[11]*z + m[15]);
      v[j + 3] = width * .5 * (1 + (m[0]*x + m[4]*y + m[8]*z + m[12]) * inv);
      v[j + 4] = height * .5 * (1 - (m[1]*x + m[5]*y + m[9]*z + m[13]) * inv);
      v[j + 5] = inv;
      normal.fromBufferAttribute(mesh.geometry.attributes.normal, i).applyNormalMatrix(normals);
      half.subVectors(camera.position, point).normalize().add(light).normalize();
      const key = .68 * Math.max(0, normal.dot(light));
      const d = .37 + .15 * normal.z + key;
      v[j + 12] = key / d;
      v[j + 6] = color ? d * color.getX(i) : d;
      v[j + 7] = color ? d * color.getY(i) : d;
      v[j + 8] = color ? d * color.getZ(i) : d;
      const h = Math.max(0, normal.dot(half)) ** 4;
      v[j + 9] = .11 * h * h * h * h;
      if (uv) {
        v[j + 10] = uv.getX(i);
        v[j + 11] = 1 - uv.getY(i);
      }
    }
    meshes.push(mesh);
  }

  // Percentage-closer filtering keeps silhouettes soft without blurring contact points.
  function shade(x, y, z, key) {
    if (key < .03 || x < 2 || x > side-2 || y < 2 || y > side-2) return 1;
    const ix = Math.floor(x), iy = Math.floor(y);
    const bias = z + .004 / key;
    let covered = 0;
    for (let a = -1; a <= 1; a++) {
      const row = (iy + a) * side;
      const wy = Math.min(1, 1.5 - Math.abs(y - iy - a - .5));
      for (let b = -1; b <= 1; b++) {
        if (shadow[row + ix + b] > bias) {
          covered += wy * Math.min(1, 1.5 - Math.abs(x - ix - b - .5));
        }
      }
    }
    return 1 - covered * key * .2;
  }

  // Both passes use the same barycentric rasterization. In the camera pass,
  // interpolate 1/w for depth and perspective-correct texture and shadow sampling.
  function raster(mesh, material, start, count, shadowPass) {
    if (!material || !material.visible || material.opacity < .5) return;
    const w = shadowPass ? side : width, h = shadowPass ? side : height;
    const target = shadowPass ? shadow : depth, pixels = image.data;
    const v = buffers.get(mesh), index = mesh.geometry.index && mesh.geometry.index.array;
    const offset = shadowPass ? 0 : 3;
    const base = material.color, tex = textureOf(material.map);
    for (let i = start; i < start + count; i += 3) {
      const a = (index ? index[i] : i) * stride;
      const b = (index ? index[i + 1] : i + 1) * stride;
      const c = (index ? index[i + 2] : i + 2) * stride;
      const ax = v[a + offset], ay = v[a + offset + 1];
      const bx = v[b + offset], by = v[b + offset + 1];
      const cx = v[c + offset], cy = v[c + offset + 1];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!area || (!shadowPass && area > 0 && material.side === THREE.FrontSide)) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5));
      const x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - .5));
      const y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - .5));
      const da = (by - cy) / area, db = (cy - ay) / area;
      const za = v[a + offset + 2], zb = v[b + offset + 2], zc = v[c + offset + 2];
      for (let y = y0; y <= y1; y++) {
        let u = da * (x0 + .5 - cx) + (cx - bx) * (y + .5 - cy) / area;
        let t = db * (x0 + .5 - cx) + (ax - cx) * (y + .5 - cy) / area;
        for (let x = x0; x <= x1; x++, u += da, t += db) {
          const s = 1 - u - t;
          if (u < -1e-6 || t < -1e-6 || s < -1e-6) continue;
          const p = y * w + x, z = u * za + t * zb + s * zc;
          if (z <= target[p]) continue;
          target[p] = z;
          if (shadowPass) continue;
          const A = u * za / z, B = t * zb / z, C = s * zc / z;
          const intensity = 2048 * shade(
            A * v[a] + B * v[b] + C * v[c],
            A * v[a+1] + B * v[b+1] + C * v[c+1],
            A * v[a+2] + B * v[b+2] + C * v[c+2],
            A * v[a+12] + B * v[b+12] + C * v[c+12]);
          const spec = A * v[a+9] + B * v[b+9] + C * v[c+9];
          let r = base.r, g = base.g, blue = base.b;
          if (tex) {
            const tx = A * v[a+10] + B * v[b+10] + C * v[c+10];
            const ty = A * v[a+11] + B * v[b+11] + C * v[c+11];
            const j = 4 * (Math.floor((tx - Math.floor(tx)) * tex.w) +
              Math.floor((ty - Math.floor(ty)) * tex.h) * tex.w);
            r *= tex.linear[tex.pixels[j]];
            g *= tex.linear[tex.pixels[j+1]];
            blue *= tex.linear[tex.pixels[j+2]];
          }
          pixels[p*4] = gamma[Math.min(4095, intensity * (spec + r * (A*v[a+6] + B*v[b+6] + C*v[c+6]))) | 0];
          pixels[p*4+1] = gamma[Math.min(4095, intensity * (spec + g * (A*v[a+7] + B*v[b+7] + C*v[c+7]))) | 0];
          pixels[p*4+2] = gamma[Math.min(4095, intensity * (spec + blue * (A*v[a+8] + B*v[b+8] + C*v[c+8]))) | 0];
        }
      }
    }
  }

  function render(scene, camera) {
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    image.data.fill(255);
    depth.fill(0);
    shadow.fill(-Infinity);
    meshes.length = 0;
    scene.traverseVisible(o => { if (o.isMesh) project(o, camera); });
    for (let pass = 0; pass < 2; pass++) {
      for (const mesh of meshes) {
        const { geometry, material } = mesh;
        if (Array.isArray(material)) {
          for (const g of geometry.groups) raster(mesh, material[g.materialIndex], g.start, g.count, !pass);
        } else {
          raster(mesh, material, 0, (geometry.index || geometry.attributes.position).count, !pass);
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  return { setSize, render };
}
