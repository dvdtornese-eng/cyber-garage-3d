import type { CourseDefinition } from '../../contracts';

export default {
  id: 'monta-e-fai-volare',
  subject: 'drones',
  level: 'basic',
  order: 1,
  titleKey: 'course.monta-e-fai-volare.title',
  promiseKey: 'course.monta-e-fai-volare.promise',
  guideId: 'tullio-droni',
  steps: [{ activityId: 'drone-build' }],
} satisfies CourseDefinition;
