import type { CourseDefinition } from '../../contracts';

export default {
  id: 'un-messaggio-nell-aria',
  subject: 'radio',
  level: 'basic',
  order: 1,
  titleKey: 'course.un-messaggio-nell-aria.title',
  promiseKey: 'course.un-messaggio-nell-aria.promise',
  guideId: 'tullio-radio',
  steps: [
    {
      activityId: 'radio-wave',
    },
    {
      activityId: 'radio-channel',
    },
    {
      activityId: 'radio-noise',
    },
  ],
  trialId: 'radio-far-voice',
} satisfies CourseDefinition;
