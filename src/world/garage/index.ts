import {
  BackSide,
  BoxGeometry,
  Color,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  Scene,
} from 'three';
import type { AreaFactory } from '../../contracts';

const createGarage: AreaFactory = async ({ definition }) => {
  const scene = new Scene();
  scene.background = new Color('#10203c');
  const room = new Mesh(
    new BoxGeometry(22, 5, 18).translate(0, 2.5, 0),
    new MeshStandardMaterial({ color: '#8d93a0', side: BackSide }),
  );
  const lamp = new PointLight('#ffd9a0', 60, 30);
  lamp.position.set(0, 4, 0);
  scene.add(new HemisphereLight('#cfe4ff', '#5b4a3c', 1.6), lamp, room);
  const bench = new BoxGeometry(2.4, 0.9, 1.1).translate(0, 0.45, 0);
  const wood = new MeshStandardMaterial({ color: '#b5794a' });
  for (const { id, position } of definition.interactables) {
    if (!id.endsWith('-bench')) continue;
    const mesh = new Mesh(bench, wood);
    mesh.position.set(...position);
    scene.add(mesh);
  }
  return { scene };
};

export default createGarage;
