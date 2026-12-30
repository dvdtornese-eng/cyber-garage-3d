import { readFileSync } from 'node:fs';
import { Color, Scene, type MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { createHighlight } from '../../src/interaction/highlight';

describe('anello sotto gli oggetti usabili', () => {
  it('ha l’arancione dei cartellini', () => {
    const theme = readFileSync('src/ui/tema.css', 'utf8');
    const tag = /--case:\s*(#[0-9a-f]{6})/.exec(theme)![1]!;
    const highlight = createHighlight(new Scene());
    highlight.show(1, false);
    const color = (highlight.ring.material as MeshBasicMaterial).color;
    expect(color.getHexString()).toBe(new Color(tag).getHexString());
  });
});
