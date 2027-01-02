import type { CourseDefinition } from '../../contracts';

export default {
  id: 'macchine-che-non-dormono',
  subject: 'servers',
  level: 'basic',
  order: 1,
  titleKey: 'course.macchine-che-non-dormono.title',
  promiseKey: 'course.macchine-che-non-dormono.promise',
  guideId: 'irene',
  steps: [
    {
      activityId: 'server-requests',
    },
    {
      activityId: 'server-cooling',
    },
    {
      activityId: 'server-backup',
    },
  ],
  trialId: 'server-night',
} satisfies CourseDefinition;
