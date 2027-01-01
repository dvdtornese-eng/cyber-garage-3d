import { Mesh, MeshStandardMaterial, ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { patchPerson, preparePerson } from '../../src/npc/skin';

describe('il materiale delle persone', () => {
  it('smorza il riflesso sui capelli e aggiunge la luce sul viso', () => {
    const shader = patchPerson(ShaderLib.standard.fragmentShader);
    expect(shader).toContain('material.specularF90 = 0.08');
    expect(shader).toContain('faceLight.color = faceFill');
    // La luce va dopo il calcolo del materiale, che le serve.
    expect(shader.indexOf('faceLight')).toBeGreaterThan(shader.indexOf('material.specularF90 = 0.08'));
  });

  it('ha materiali suoi, così si illumina una persona sola', () => {
    const shared = new MeshStandardMaterial();
    const owned: MeshStandardMaterial[] = [];
    const [one, two] = [new Mesh(undefined, shared), new Mesh(undefined, shared)];
    const first = preparePerson(one, owned);
    const second = preparePerson(two, owned);
    expect(one.material).not.toBe(shared);
    expect(one.material).not.toBe(two.material);
    expect(first).not.toBe(second);
    expect(owned).toHaveLength(2);
  });
});
