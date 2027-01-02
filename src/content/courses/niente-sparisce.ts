import type { CourseDefinition } from '../../contracts';

export default {
  id: 'niente-sparisce',
  subject: 'forensics',
  level: 'basic',
  order: 1,
  titleKey: 'course.niente-sparisce.title',
  promiseKey: 'course.niente-sparisce.promise',
  guideId: 'elio',
  steps: [
    {
      activityId: 'untouched-original',
    },
    {
      activityId: 'what-vanishes-first',
    },
    {
      activityId: 'photo-clues',
    },
  ],
  trialId: 'missing-sign',
} satisfies CourseDefinition;
