import { Mesh, MeshStandardMaterial, ShaderLib, Texture, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { calmHair } from '../../src/npc/hair';

const compiled = (material: MeshStandardMaterial) => {
  const shader = { fragmentShader: ShaderLib.standard.fragmentShader, vertexShader: '', uniforms: {} };
  material.onBeforeCompile(
    shader as unknown as Parameters<typeof material.onBeforeCompile>[0],
    null as unknown as WebGLRenderer,
  );
  return shader.fragmentShader;
};

describe('i capelli in controluce', () => {
  it('smorza il riflesso radente dove la mappa dice che ci sono capelli', () => {
    const material = new MeshStandardMaterial({ metalnessMap: new Texture() });
    calmHair(new Mesh(undefined, material));
    expect(compiled(material)).toContain('material.specularF90 = 0.08');
  });

  it('lascia come sono i materiali senza quella mappa', () => {
    const material = new MeshStandardMaterial();
    calmHair(new Mesh(undefined, material));
    expect(compiled(material)).toBe(ShaderLib.standard.fragmentShader);
  });
});
