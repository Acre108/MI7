import * as THREE from 'three';
import { illustrative, illustrativeEdge } from './style';

const width = illustrativeEdge === 'graphic' ? 0.055 : 0.15;
// Shape diffuse light independently of specular, so glaze, metal and rain still shine.
const diffuse = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  /* glsl */ `
    float lightBand = smoothstep(${0.38 - width}, ${0.38 + width}, dotNL);
    float paintedLight = mix(dotNL, lightBand, 0.68);
    vec3 transitionTint = mix(vec3(1.0, 0.75, 0.72), vec3(1.0), lightBand);
    reflectedLight.directDiffuse += paintedLight * directLight.color * transitionTint * BRDF_Lambert( material.diffuseColor );
  `,
);

export function illustrativeMaterial(material: THREE.MeshStandardMaterial) {
  const compile = illustrative() ? compileIllustrative : THREE.Material.prototype.onBeforeCompile;
  if (material.onBeforeCompile !== compile) {
    material.onBeforeCompile = compile;
    material.needsUpdate = true;
  }
  return material;
}

const compileIllustrative: THREE.Material['onBeforeCompile'] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', diffuse);
};

/** The same painted light for a material that has its own shader changes (the backdrop's
 *  facades): call it from that material's onBeforeCompile. */
export function illustrativeShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  if (illustrative()) compileIllustrative(shader, undefined as unknown as THREE.WebGLRenderer);
}
