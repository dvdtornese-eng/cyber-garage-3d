import type { CourseDefinition } from '../../contracts';

export default {
  id: 'la-rete-in-ordine',
  subject: 'network',
  level: 'basic',
  order: 1,
  titleKey: 'course.la-rete-in-ordine.title',
  promiseKey: 'course.la-rete-in-ordine.promise',
  guideId: 'miro-rete',
  steps: [{ activityId: 'network-safety' }],
} satisfies CourseDefinition;
