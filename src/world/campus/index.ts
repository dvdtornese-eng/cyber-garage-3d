import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
} from 'three';
import type { AreaFactory } from '../../contracts';

const createCampus: AreaFactory = async () => {
  const scene = new Scene();
  scene.background = new Color('#8fc9f2');
  scene.fog = new Fog('#8fc9f2', 40, 110);
  const sun = new DirectionalLight('#fff2d8', 2.4);
  sun.position.set(18, 30, 14);
  const ground = new Mesh(
    new PlaneGeometry(120, 120).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: '#b9b2a6' }),
  );
  const garage = new Mesh(new BoxGeometry(18, 7, 8), new MeshStandardMaterial({ color: '#d9dde4' }));
  garage.position.set(0, 3.5, -22);
  scene.add(new HemisphereLight('#dff1ff', '#7c8a5a', 1.4), sun, ground, garage);
  return { scene };
};

export default createCampus;
