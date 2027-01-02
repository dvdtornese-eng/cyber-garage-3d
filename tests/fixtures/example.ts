import {
  SUBJECTS,
  type AchievementDefinition,
  type ActivityDefinition,
  type AreaDefinition,
  type CourseDefinition,
  type DialogueDefinition,
  type DiscoveryDefinition,
  type ExplorableObject,
  type FavourDefinition,
  type GameContent,
  type MinigameDefinition,
  type ModelDefinition,
  type NpcDefinition,
  type Simulation,
  type SkillDefinition,
  type SoundDefinition,
} from '../../src/contracts';

/** Esempio completo e valido di ogni contratto: una lampada con batteria e interruttore. */

type LampState = { battery: boolean; on: boolean };

const simulation: Simulation<LampState> = {
  id: 'lamp',
  version: 1,
  goalIds: ['powered', 'lit'],
  initial: () => ({ battery: false, on: false }),
  apply(state, action) {
    switch (action.type) {
      case 'insert-battery':
        return { state: { ...state, battery: true }, accepted: true };
      case 'toggle':
        return state.battery
          ? { state: { ...state, on: !state.on }, accepted: true }
          : { state, accepted: false, feedbackKey: 'lamp.no-power' };
      default:
        return { state, accepted: false };
    }
  },
  check(state, goalId) {
    const reached = goalId === 'powered' ? state.battery : state.battery && state.on;
    return { reached, feedbackKeys: reached ? [] : ['lamp.no-power'] };
  },
};

const object: ExplorableObject = {
  id: 'lamp',
  version: 1,
  nameKey: 'lamp.name',
  introKey: 'lamp.intro',
  model: { kind: 'code', builder: 'lamp' },
  parts: [
    { id: 'base', node: 'base', nameKey: 'lamp.base', functionKey: 'lamp.base.use', explode: [0, 0, 0] },
    {
      id: 'bulb',
      node: 'bulb',
      parentId: 'base',
      nameKey: 'lamp.bulb',
      functionKey: 'lamp.bulb.use',
      explode: [0, 0.2, 0],
      relatedPartIds: ['base'],
    },
  ],
  flows: [{ id: 'power', nameKey: 'lamp.flow', kind: 'energy', partIds: ['base', 'bulb'] }],
};

const activity: ActivityDefinition = {
  id: 'light-the-lamp',
  version: 1,
  titleKey: 'lamp.title',
  summaryKey: 'lamp.intro',
  level: 'intro',
  simulationId: 'lamp',
  objectId: 'lamp',
  modules: [
    {
      id: 'power',
      titleKey: 'lamp.title',
      objectiveKey: 'lamp.goal',
      steps: [
        {
          id: 'battery',
          instructionKey: 'lamp.step.battery',
          hintKeys: ['lamp.hint'],
          goalId: 'powered',
          actionTypes: ['insert-battery'],
          demo: [
            { kind: 'say', textKey: 'lamp.hint' },
            { kind: 'focus', partId: 'base' },
            { kind: 'action', action: { type: 'insert-battery' } },
          ],
          successKey: 'lamp.done',
        },
        {
          id: 'switch',
          instructionKey: 'lamp.step.switch',
          hintKeys: [],
          goalId: 'lit',
          actionTypes: ['toggle'],
          demo: [
            { kind: 'action', action: { type: 'toggle' } },
            { kind: 'wait', ms: 500 },
          ],
          successKey: 'lamp.done',
        },
      ],
    },
  ],
};

/** Un caso: una situazione da risolvere. Parte con la batteria già dentro. */
const fix: ActivityDefinition = {
  id: 'lamp-is-off',
  version: 1,
  kind: 'case',
  titleKey: 'lamp.title',
  summaryKey: 'lamp.intro',
  level: 'intro',
  simulationId: 'lamp',
  setup: { battery: true },
  stationId: 'table',
  skills: ['lamps'],
  learnedKeys: ['lamp.done'],
  modules: [{ ...activity.modules[0]!, steps: [activity.modules[0]!.steps[1]!] }],
};

const trial: ActivityDefinition = { ...fix, id: 'lamp-trial', kind: 'trial' };

const skill: SkillDefinition = { id: 'lamps', subject: 'electronics', nameKey: 'lamp.goal' };

const course: CourseDefinition = {
  id: 'lamps-course',
  subject: 'electronics',
  level: 'basic',
  order: 1,
  titleKey: 'lamp.title',
  promiseKey: 'lamp.goal',
  guideId: 'guide',
  steps: [
    { objectId: 'lamp' },
    { activityId: 'light-the-lamp' },
    { activityId: 'lamp-is-off', optional: true },
  ],
  trialId: 'lamp-trial',
};

const favour: FavourDefinition = {
  id: 'guide-lamp',
  npcId: 'guide',
  titleKey: 'lamp.title',
  summaryKey: 'lamp.goal',
  target: { kind: 'activity', activityId: 'light-the-lamp' },
};

const discovery: DiscoveryDefinition = {
  id: 'under-the-table',
  titleKey: 'lamp.name',
  clueKey: 'lamp.hint',
  storyKey: 'lamp.intro',
  trigger: { kind: 'stay', areaId: 'room', position: [3, 0, 2], radius: 1, posture: 'crouch', seconds: 1 },
  opens: { kind: 'play', minigameId: 'blink' },
};

const minigame: MinigameDefinition = {
  id: 'blink',
  titleKey: 'lamp.name',
  ruleKey: 'lamp.goal',
  placeKey: 'room.name',
  recordKey: 'lamp.done',
  levels: 2,
  better: 'high',
  requires: [{ kind: 'discovered', discoveryId: 'under-the-table' }],
};

const achievement: AchievementDefinition = {
  id: 'first-light',
  titleKey: 'lamp.title',
  howKey: 'lamp.goal',
  when: [
    { kind: 'activity-completed', activityId: 'light-the-lamp' },
    { kind: 'count', of: 'minigame', atLeast: 1 },
  ],
};

const model: ModelDefinition = {
  id: 'person',
  url: 'person.glb',
  kind: 'character',
  credit: { author: 'original', license: 'original' },
  budget: { triangles: 5000, kilobytes: 500, textureSize: 512 },
  animations: ['idle', 'walk', 'wave'],
};

const npc: NpcDefinition = {
  id: 'guide',
  nameKey: 'guide.name',
  modelId: 'person',
  start: { position: [1, 0, 1], heading: 0 },
  routine: [
    { kind: 'walk', to: [2, 0, 1] },
    { kind: 'stay', seconds: 4, animation: 'wave' },
  ],
  dialogueId: 'guide-hello',
};

const dialogue: DialogueDefinition = {
  id: 'guide-hello',
  entries: [{ nodeId: 'again', when: [{ kind: 'flag', flag: 'met-guide' }] }, { nodeId: 'hello' }],
  nodes: [
    {
      id: 'hello',
      speaker: 'guide',
      textKey: 'guide.hello',
      effects: [{ kind: 'set-flag', flag: 'met-guide', value: true }],
      choices: [
        { textKey: 'guide.ask', next: 'again' },
        { textKey: 'guide.bye', next: null },
      ],
    },
    {
      id: 'again',
      speaker: 'guide',
      textKey: 'guide.again',
      effects: [{ kind: 'offer', favourId: 'guide-lamp' }],
    },
  ],
};

const area: AreaDefinition = {
  id: 'room',
  nameKey: 'room.name',
  bounds: { min: [-5, -5], max: [5, 5] },
  spawns: { default: { position: [0, 0, 0], heading: 0 } },
  colliders: [{ kind: 'box', center: [3, 3], size: [1, 1] }],
  interactables: [
    {
      id: 'table',
      labelKey: 'lamp.name',
      position: [3, 0, 3],
      radius: 2,
      availability: 'ready',
      actions: [
        { labelKey: 'lamp.name', kind: 'explore', objectId: 'lamp' },
        { labelKey: 'lamp.title', kind: 'activity', activityId: 'light-the-lamp' },
      ],
    },
  ],
  npcIds: ['guide'],
  musicId: 'calm',
};

const sound: SoundDefinition = {
  id: 'calm',
  channel: 'music',
  url: 'calm.ogg',
  loop: true,
  credit: { author: 'original', license: 'original' },
};

const texts = [
  'lamp.name',
  'lamp.intro',
  'lamp.base',
  'lamp.base.use',
  'lamp.bulb',
  'lamp.bulb.use',
  'lamp.flow',
  'lamp.title',
  'lamp.goal',
  'lamp.step.battery',
  'lamp.step.switch',
  'lamp.hint',
  'lamp.done',
  'lamp.no-power',
  'guide.name',
  'guide.hello',
  'guide.again',
  'guide.ask',
  'guide.bye',
  'room.name',
  ...SUBJECTS.map((id) => `subject.${id}`),
];

const map = <T extends { id: string }>(item: T) => new Map([[item.id, item]]);

export const example: GameContent = {
  areas: map(area),
  objects: map(object),
  activities: new Map([activity, fix, trial].map((item) => [item.id, item])),
  courses: map(course),
  skills: map(skill),
  favours: map(favour),
  discoveries: map(discovery),
  minigames: map(minigame),
  achievements: map(achievement),
  simulations: map(simulation as unknown as Simulation),
  npcs: map(npc),
  dialogues: map(dialogue),
  models: map(model),
  sounds: map(sound),
  texts: new Map(texts.map((key) => [key, `Testo di ${key}`])),
};
