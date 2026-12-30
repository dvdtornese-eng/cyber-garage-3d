import { describe, expect, it } from 'vitest';
import {
  createPose,
  FORE,
  GRIP,
  HALF,
  LOAD,
  poseAt,
  REACH,
  SHOULDER,
  UPPER,
} from '../../src/world/garage/rooms/robotics/arm';

describe('braccio della cella', () => {
  it('tiene la presa sulla verticale della cassetta e non scende sotto il piano', () => {
    const pose = createPose();
    for (let t = 0; t < HALF * 2; t += 0.05) {
      poseAt(t, pose);
      expect(UPPER * Math.cos(pose.shoulder) + FORE * Math.cos(pose.elbow)).toBeCloseTo(REACH);
      const grip = SHOULDER + UPPER * Math.sin(pose.shoulder) + FORE * Math.sin(pose.elbow) - GRIP;
      expect(grip).toBeCloseTo(pose.height);
      expect(grip).toBeGreaterThanOrEqual(LOAD - 1e-6);
    }
  });

  it('prende e lascia la cassetta quando è appoggiata, e riparte da dove finisce', () => {
    const pose = createPose();
    for (const t of [1.5, 6.4]) {
      poseAt(t, pose);
      expect(pose.height).toBeCloseTo(LOAD);
      expect(Math.abs(Math.sin(pose.yaw))).toBeCloseTo(0);
    }
    const start = { ...poseAt(0, pose) };
    expect(poseAt(HALF * 2 - 1e-6, pose).yaw).toBeCloseTo(start.yaw);
    expect(pose.side).toBe(start.side);
  });
});
