import type { CourseDefinition } from '../../contracts';

export default {
  id: 'da-dove-arriva-la-corrente',
  subject: 'energy',
  level: 'basic',
  order: 1,
  titleKey: 'course.da-dove-arriva-la-corrente.title',
  promiseKey: 'course.da-dove-arriva-la-corrente.promise',
  guideId: 'nives-energia',
  steps: [
    {
      activityId: 'energy-meter',
    },
    {
      activityId: 'energy-sources',
    },
    {
      activityId: 'energy-peak',
    },
  ],
  trialId: 'energy-blackout',
} satisfies CourseDefinition;
