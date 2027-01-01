import { BoxGeometry, Group, Mesh, MeshStandardMaterial, ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { withSurfaces } from '../../src/rendering/surfaces';
import { seeThrough, thin, thinScene } from '../../src/rendering/see-through';

/** Il programma come lo riceve `onBeforeCompile`, prima che three.js sostituisca gli `#include`. */
const program = () => ({
  uniforms: {} as Record<string, unknown>,
  vertexShader: ShaderLib.standard.vertexShader,
  fragmentShader: ShaderLib.standard.fragmentShader,
});

describe('ciò che copre il giocatore si dirada', () => {
  it('aggiunge il diradamento senza perdere ciò che il materiale faceva già', () => {
    const material = withSurfaces(new MeshStandardMaterial({ vertexColors: true }));
    const key = material.customProgramCacheKey();
    thin(material);
    thin(material);
    const shader = program();
    material.onBeforeCompile(shader as never, {} as never);
    expect(shader.uniforms.seeThrough).toBe(seeThrough);
    expect(shader.uniforms.surfaceSheet).toBeDefined();
    expect(shader.fragmentShader).toContain('discard');
    expect(shader.fragmentShader).toContain('surfaceTexel');
    expect(shader.vertexShader.match(/vSeen = /g)).toHaveLength(1);
    expect(material.customProgramCacheKey()).toBe(`${key}|thin`);
  });

  it('tocca solo ciò che è abbastanza alto da coprire', () => {
    const scene = new Group();
    const pole = new Mesh(new BoxGeometry(0.2, 3, 0.2).translate(0, 1.5, 0), new MeshStandardMaterial());
    const paving = new Mesh(new BoxGeometry(10, 0.1, 10), new MeshStandardMaterial());
    const leaves = new Mesh(new BoxGeometry(2, 1, 2), new MeshStandardMaterial());
    leaves.position.y = 3;
    scene.add(pole, paving, leaves);
    thinScene(scene, 0);
    const taught = (mesh: Mesh) =>
      (mesh.material as MeshStandardMaterial).customProgramCacheKey().endsWith('|thin');
    expect(taught(pole)).toBe(true);
    expect(taught(leaves)).toBe(true);
    expect(taught(paving)).toBe(false);
  });
});
