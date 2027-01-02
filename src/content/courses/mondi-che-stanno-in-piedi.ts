import type { CourseDefinition } from '../../contracts';

export default {
  id: 'mondi-che-stanno-in-piedi',
  subject: 'virtual',
  level: 'basic',
  order: 1,
  titleKey: 'course.mondi-che-stanno-in-piedi.title',
  promiseKey: 'course.mondi-che-stanno-in-piedi.promise',
  guideId: 'amal-virtuale',
  steps: [
    {
      activityId: 'virtual-eyes',
    },
    {
      activityId: 'virtual-comfort',
    },
    {
      activityId: 'virtual-space',
    },
  ],
  trialId: 'virtual-room',
} satisfies CourseDefinition;
