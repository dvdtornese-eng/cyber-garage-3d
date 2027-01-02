import type { CourseDefinition } from '../../contracts';

export default {
  id: 'chiavi-e-segreti',
  subject: 'security',
  level: 'basic',
  order: 1,
  titleKey: 'course.chiavi-e-segreti.title',
  promiseKey: 'course.chiavi-e-segreti.promise',
  guideId: 'vera',
  steps: [
    {
      activityId: 'lock-strength',
    },
    {
      activityId: 'keyring',
    },
    {
      activityId: 'night-login',
    },
  ],
  trialId: 'vera-holiday',
} satisfies CourseDefinition;
