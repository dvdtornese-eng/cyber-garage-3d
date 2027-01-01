import type { CourseDefinition } from '../../contracts';

export default {
  id: 'il-braccio-obbedisce',
  subject: 'robotics',
  level: 'basic',
  order: 1,
  titleKey: 'course.il-braccio-obbedisce.title',
  promiseKey: 'course.il-braccio-obbedisce.promise',
  guideId: 'rocco',
  steps: [{ activityId: 'robot-arm' }],
} satisfies CourseDefinition;
