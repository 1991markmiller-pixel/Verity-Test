// Эффект PS2/PS1: вершины «прилипают» к сетке экрана → лёгкое дрожание.
import * as THREE from 'three';

export const psxUniforms = { uSnap: { value: new THREE.Vector2(160, 120) } };

export function setSnapResolution(w, h) {
  psxUniforms.uSnap.value.set(w / 2, h / 2);
}

export function psx(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = psxUniforms.uSnap;
    sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 pp = gl_Position;
        if (pp.w > 0.0) {
          pp.xy = floor(pp.xy / pp.w * uSnap + 0.5) / uSnap * pp.w;
          gl_Position = pp;
        }
      }`);
  };
  mat.customProgramCacheKey = () => 'psx';
  return mat;
}

// Материал с освещением (Lambert) + PS2-дрожание
export function lambert(opts) {
  return psx(new THREE.MeshLambertMaterial(opts));
}

// Материал без освещения (экраны, лампы, таблички)
export function basic(opts) {
  return psx(new THREE.MeshBasicMaterial(opts));
}
