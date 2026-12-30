import {
  Color,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  type Material,
  type Object3D,
  type Scene,
} from 'three';
import type { MeshStandardMaterial } from 'three';

/** Lo stesso arancione dei cartellini (`--case` in ui/tema.css). */
const ACCENT = new Color('#fa9f0b');
const NEUTRAL = new Color('#e8eef8');

/** Anello a terra e, se la scena ha il nodo, un leggero bagliore su copie dei suoi materiali. */
export function createHighlight(scene: Scene) {
  // Due anelli sovrapposti: bordo netto e alone. La geometria la libera il motore con la scena.
  const material = (opacity: number) =>
    new MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, toneMapped: false });
  const ring = new Mesh(new RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), material(0.9));
  const halo = new Mesh(new RingGeometry(0.72, 1.18, 48).rotateX(-Math.PI / 2), material(0.22));
  ring.add(halo);
  ring.visible = false;
  scene.add(ring);

  const originals = new Map<Mesh, Material | Material[]>();
  const glowing: MeshStandardMaterial[] = [];
  let size = 1;
  let time = 0;

  const restore = () => {
    for (const [mesh, original] of originals) mesh.material = original;
    originals.clear();
    for (const copy of glowing) copy.dispose();
    glowing.length = 0;
  };

  const glow = (node: Object3D) =>
    node.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      const copy = (source: Material) => {
        if (!('emissive' in source)) return source;
        const clone = source.clone() as MeshStandardMaterial;
        // Chi già brilla (vetri, insegne) non deve spegnersi: il bagliore si somma.
        clone.userData = { base: clone.emissive.getHex() ? clone.emissiveIntensity : 0 };
        clone.emissive.copy(ACCENT);
        clone.emissiveMap = null;
        glowing.push(clone);
        return clone;
      };
      originals.set(child, child.material);
      child.material = Array.isArray(child.material) ? child.material.map(copy) : copy(child.material);
    });

  return {
    ring,
    /** `name` assente: solo l'anello. `neutral`: postazioni non ancora aperte. */
    show(radius: number, neutral: boolean, name?: string) {
      restore();
      size = radius;
      time = 0;
      ring.visible = true;
      for (const mesh of [ring, halo]) mesh.material.color.copy(neutral ? NEUTRAL : ACCENT);
      const node = !neutral && name ? scene.getObjectByName(name) : undefined;
      if (node) glow(node);
    },
    hide() {
      restore();
      ring.visible = false;
    },
    update(delta: number, still: boolean) {
      if (!ring.visible) return;
      time += delta;
      const wave = still ? 0 : Math.sin(time * 4);
      ring.scale.setScalar(size * (1 + wave * 0.05));
      for (const copy of glowing)
        copy.emissiveIntensity = (copy.userData.base as number) + 0.16 + wave * 0.08;
    },
  };
}
export type Highlight = ReturnType<typeof createHighlight>;
