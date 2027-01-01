import type { CourseDefinition } from '../../contracts';

export default {
  id: 'dal-disegno-al-pezzo',
  subject: 'printing',
  level: 'basic',
  order: 1,
  titleKey: 'course.dal-disegno-al-pezzo.title',
  promiseKey: 'course.dal-disegno-al-pezzo.promise',
  guideId: 'teo',
  steps: [{ activityId: 'print-3d' }],
} satisfies CourseDefinition;
