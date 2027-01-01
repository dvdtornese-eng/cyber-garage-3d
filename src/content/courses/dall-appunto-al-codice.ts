import type { CourseDefinition } from '../../contracts';

export default {
  id: 'dall-appunto-al-codice',
  subject: 'ideas',
  level: 'basic',
  order: 1,
  titleKey: 'course.dall-appunto-al-codice.title',
  promiseKey: 'course.dall-appunto-al-codice.promise',
  guideId: 'amal-studio',
  steps: [{ activityId: 'second-brain' }, { activityId: 'concept-map' }, { activityId: 'vibe-coding' }],
} satisfies CourseDefinition;
