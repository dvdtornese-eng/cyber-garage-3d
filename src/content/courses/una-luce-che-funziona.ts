import type { CourseDefinition } from '../../contracts';

export default {
  id: 'una-luce-che-funziona',
  subject: 'electronics',
  level: 'basic',
  order: 1,
  titleKey: 'course.una-luce-che-funziona.title',
  promiseKey: 'course.una-luce-che-funziona.promise',
  guideId: 'ada',
  steps: [{ objectId: 'electronics-board' }, { activityId: 'led-circuit' }],
} satisfies CourseDefinition;
