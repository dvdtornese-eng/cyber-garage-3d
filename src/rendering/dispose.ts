import {
  InstancedMesh,
  Light,
  Mesh,
  Scene,
  SkinnedMesh,
  Texture,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';

/** Risorse dei modelli condivisi: le libera la cache dei modelli, non la singola scena. */
export const shared = new WeakSet<object>();

type Resource = BufferGeometry | Material | Texture;

export function resourcesOf(root: Object3D): Set<Resource> {
  const found = new Set<Resource>();
  root.traverse((node) => {
    const { geometry, material } = node as Partial<Mesh>;
    if (geometry) found.add(geometry);
    for (const item of [material ?? []].flat()) {
      found.add(item);
      for (const value of Object.values(item)) if (value instanceof Texture) found.add(value);
    }
  });
  if (root instanceof Scene)
    for (const value of [root.background, root.environment]) if (value instanceof Texture) found.add(value);
  return found;
}

/** Libera la memoria grafica di una scena, tranne ciò che appartiene ai modelli condivisi. */
export function disposeTree(root: Object3D): void {
  for (const resource of resourcesOf(root)) if (!shared.has(resource)) resource.dispose();
  root.traverse((node) => {
    if (node instanceof InstancedMesh) node.dispose();
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
    if (node instanceof Light) node.dispose();
  });
  root.clear();
}
