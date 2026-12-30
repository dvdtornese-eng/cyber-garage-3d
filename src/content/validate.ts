import {
  CHARACTER_ANIMATIONS,
  ID_PATTERN,
  MIN_DOOR,
  MODEL_LIMITS,
  WALL_THICKNESS,
  demoActions,
  type ActivityDefinition,
  type Condition,
  type GameContent,
  type InteractionTarget,
  type Simulation,
} from '../contracts';

/** Parole che non devono comparire nei testi: «missioni» e nomi di prodotti reali. */
const FORBIDDEN_WORDS = /\bmission[ei]\b|raspberry|arduino/i;

/** Controlla tutti i contenuti. Restituisce i problemi in parole leggibili: elenco vuoto = tutto a posto. */
export function validateContent(content: GameContent): string[] {
  const problems: string[] = [];
  const problem = (where: string, what: string) => problems.push(`${where}: ${what}`);

  const needId = (where: string, id: string) => {
    if (!ID_PATTERN.test(id)) problem(where, `identificatore «${id}» non valido`);
  };
  const needRef = (
    where: string,
    map: ReadonlyMap<string, unknown>,
    kind: string,
    id: string | undefined,
  ) => {
    if (id !== undefined && !map.has(id)) problem(where, `${kind} «${id}» non esiste`);
  };
  const needUnique = (where: string, ids: readonly string[]) => {
    ids.forEach((id) => needId(where, id));
    for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index)))
      problem(where, `«${id}» è ripetuto`);
  };

  /** Ogni proprietà che finisce per Key o Keys deve puntare a un testo. */
  const checkTexts = (where: string, value: unknown): void => {
    if (Array.isArray(value)) return value.forEach((item) => checkTexts(where, item));
    if (typeof value !== 'object' || value === null) return;
    for (const [name, inner] of Object.entries(value)) {
      if (/Keys?$/.test(name)) [inner].flat().forEach((key) => needRef(where, content.texts, 'testo', key));
      else checkTexts(where, inner);
    }
  };

  const checkConditions = (where: string, conditions: readonly Condition[] | undefined): void => {
    for (const condition of conditions ?? []) {
      if (condition.kind === 'not') checkConditions(where, [condition.condition]);
      if ('objectId' in condition) needRef(where, content.objects, 'oggetto', condition.objectId);
      if ('activityId' in condition) {
        needRef(where, content.activities, 'attività', condition.activityId);
        const modules = content.activities.get(condition.activityId)?.modules;
        if (
          condition.kind === 'module-completed' &&
          modules &&
          !modules.some((m) => m.id === condition.moduleId)
        )
          problem(where, `modulo «${condition.moduleId}» non esiste`);
      }
    }
  };

  const checkTarget = (where: string, target: InteractionTarget): void => {
    switch (target.kind) {
      case 'explore':
        return needRef(where, content.objects, 'oggetto', target.objectId);
      case 'activity':
        return needRef(where, content.activities, 'attività', target.activityId);
      case 'talk':
        return needRef(where, content.npcs, 'personaggio', target.npcId);
      case 'travel': {
        needRef(where, content.areas, 'area', target.areaId);
        const area = content.areas.get(target.areaId);
        if (area && !(target.spawnId in area.spawns)) problem(where, `arrivo «${target.spawnId}» non esiste`);
      }
    }
  };

  for (const [name, map] of Object.entries(content)) {
    if (name === 'texts') continue;
    for (const [id, item] of map) {
      needId(name, id);
      checkTexts(`${name}/${id}`, item);
    }
  }

  for (const [key, text] of content.texts) {
    if (text.trim() === '') problem(`testo/${key}`, 'è vuoto');
    if (FORBIDDEN_WORDS.test(text)) problem(`testo/${key}`, 'contiene una parola da non usare');
  }

  for (const area of content.areas.values()) {
    const where = `areas/${area.id}`;
    const [minX, minZ] = area.bounds.min;
    const [maxX, maxZ] = area.bounds.max;
    if (minX >= maxX || minZ >= maxZ) problem(where, 'confini non validi');
    for (const [id, spawn] of Object.entries(area.spawns)) {
      const [x, , z] = spawn.position;
      if (x < minX || x > maxX || z < minZ || z > maxZ) problem(where, `arrivo «${id}» fuori dai confini`);
    }
    needUnique(
      where,
      area.interactables.map((item) => item.id),
    );
    for (const room of area.rooms ?? []) {
      const place = `${where}/${room.id}`;
      needId(place, room.id);
      needRef(place, content.texts, 'testo', room.nameKey);
      checkConditions(place, room.requires);
      for (const { side, at, width, to } of room.openings) {
        if (width < MIN_DOOR) problem(place, `il varco verso «${to}» è più stretto di ${MIN_DOOR} m`);
        const axis = side === 'north' || side === 'south' ? 0 : 1;
        if (at - width / 2 < room.min[axis] || at + width / 2 > room.max[axis])
          problem(place, `il varco verso «${to}» esce dal muro`);
        const other = area.rooms!.find((candidate) => candidate.id === to)!;
        const gap =
          side === 'north'
            ? room.min[1] - other.max[1]
            : side === 'south'
              ? other.min[1] - room.max[1]
              : side === 'west'
                ? room.min[0] - other.max[0]
                : other.min[0] - room.max[0];
        if (Math.abs(gap - WALL_THICKNESS) > 1e-6)
          problem(place, `fra questa stanza e «${to}» servono ${WALL_THICKNESS} m`);
      }
      for (const other of area.rooms!)
        if (
          other !== room &&
          room.min[0] < other.max[0] &&
          other.min[0] < room.max[0] &&
          room.min[1] < other.max[1] &&
          other.min[1] < room.max[1]
        )
          problem(place, `si sovrappone a «${other.id}»`);
    }
    area.npcIds.forEach((id) => needRef(where, content.npcs, 'personaggio', id));
    needRef(where, content.sounds, 'suono', area.musicId);
    for (const item of area.interactables) {
      if (item.availability === 'ready' && item.actions.length === 0)
        problem(where, `«${item.id}» non fa nulla`);
      item.actions.forEach((action) => checkTarget(`${where}/${item.id}`, action));
      checkConditions(`${where}/${item.id}`, item.requires);
    }
  }

  for (const object of content.objects.values()) {
    const where = `objects/${object.id}`;
    const parents = new Map(object.parts.map((part) => [part.id, part.parentId]));
    needUnique(where, [...object.parts.map((part) => part.id)]);
    if (object.model.kind === 'asset') needRef(where, content.models, 'modello', object.model.assetId);
    for (const part of object.parts) {
      [part.parentId, ...(part.relatedPartIds ?? [])].forEach((id) => needRef(where, parents, 'parte', id));
      const seen = new Set<string>();
      for (let id: string | undefined = part.id; id !== undefined; id = parents.get(id)) {
        if (seen.has(id)) {
          problem(where, `«${part.id}» è montata su sé stessa`);
          break;
        }
        seen.add(id);
      }
    }
    for (const flow of object.flows ?? []) flow.partIds.forEach((id) => needRef(where, parents, 'parte', id));
  }

  for (const activity of content.activities.values()) {
    const where = `activities/${activity.id}`;
    needRef(where, content.simulations, 'simulazione', activity.simulationId);
    needRef(where, content.objects, 'oggetto', activity.objectId);
    checkConditions(where, activity.requires);
    needUnique(
      where,
      activity.modules.map((module) => module.id),
    );
    if (activity.modules.length === 0) problem(where, 'non ha moduli');
    for (const module of activity.modules) {
      needUnique(
        `${where}/${module.id}`,
        module.steps.map((step) => step.id),
      );
      if (module.steps.length === 0) problem(`${where}/${module.id}`, 'non ha passi');
    }
    const parts = activity.objectId ? content.objects.get(activity.objectId)?.parts : undefined;
    for (const step of activity.modules.flatMap((module) => module.steps))
      for (const beat of step.demo)
        if (beat.kind === 'focus' && !parts?.some((part) => part.id === beat.partId))
          problem(where, `la dimostrazione indica la parte «${beat.partId}», che non esiste`);
    const simulation = content.simulations.get(activity.simulationId);
    if (simulation) problems.push(...checkDemos(activity, simulation));
  }

  for (const npc of content.npcs.values()) {
    const where = `npcs/${npc.id}`;
    needRef(where, content.models, 'modello', npc.modelId);
    needRef(where, content.dialogues, 'dialogo', npc.dialogueId);
    const animations = content.models.get(npc.modelId)?.animations;
    for (const step of npc.routine)
      if (step.kind === 'stay' && animations && !animations.includes(step.animation))
        problem(where, `il modello non ha l'animazione «${step.animation}»`);
  }

  for (const dialogue of content.dialogues.values()) {
    const where = `dialogues/${dialogue.id}`;
    const nodes = new Map(dialogue.nodes.map((node) => [node.id, node]));
    needUnique(
      where,
      dialogue.nodes.map((node) => node.id),
    );
    if (dialogue.entries.at(-1)?.when?.length !== undefined && dialogue.entries.at(-1)!.when!.length > 0)
      problem(where, "l'ultimo inizio deve essere senza condizioni");
    if (dialogue.entries.length === 0) problem(where, 'non ha un inizio');
    for (const entry of dialogue.entries) {
      needRef(where, nodes, 'battuta', entry.nodeId);
      checkConditions(where, entry.when);
    }
    for (const node of dialogue.nodes) {
      if (node.speaker !== 'player') needRef(where, content.npcs, 'personaggio', node.speaker);
      needRef(where, nodes, 'battuta', node.next);
      for (const choice of node.choices ?? []) {
        needRef(where, nodes, 'battuta', choice.next ?? undefined);
        checkConditions(where, choice.when);
      }
      if (node.choices && !node.choices.some((choice) => !choice.when?.length))
        problem(where, `«${node.id}» può restare senza risposte`);
    }
  }

  for (const model of content.models.values()) {
    const where = `models/${model.id}`;
    const limit = MODEL_LIMITS[model.kind];
    for (const key of ['triangles', 'kilobytes', 'textureSize'] as const)
      if (model.budget[key] > limit[key]) problem(where, `${key} oltre il limite di ${limit[key]}`);
    if (model.kind === 'character')
      for (const name of CHARACTER_ANIMATIONS.slice(0, 2))
        if (!model.animations?.includes(name)) problem(where, `manca l'animazione «${name}»`);
  }
  for (const [kind, map] of [
    ['models', content.models],
    ['sounds', content.sounds],
  ] as const)
    for (const item of map.values())
      if (item.credit.license !== 'original' && !item.credit.source)
        problem(`${kind}/${item.id}`, 'manca la pagina di origine');

  return problems;
}

/** Riproduce tutte le dimostrazioni in ordine: ogni passo deve raggiungere il suo obiettivo, sempre allo stesso modo. */
export function checkDemos(activity: ActivityDefinition, simulation: Simulation): string[] {
  const problems: string[] = [];
  const run = (report: boolean): string => {
    let state = simulation.initial();
    for (const module of activity.modules) {
      for (const step of module.steps) {
        const where = `activities/${activity.id}/${module.id}/${step.id}`;
        const note = (what: string) => report && problems.push(`${where}: ${what}`);
        if (!simulation.goalIds.includes(step.goalId)) note(`obiettivo «${step.goalId}» sconosciuto`);
        for (const action of demoActions(step.demo)) {
          if (!step.actionTypes.includes(action.type))
            note(`azione «${action.type}» non offerta al giocatore`);
          const before = JSON.stringify(state);
          const result = simulation.apply(state, action);
          if (!result.accepted) note(`azione «${action.type}» rifiutata`);
          if (JSON.stringify(state) !== before) note(`azione «${action.type}» modifica lo stato ricevuto`);
          state = result.state;
        }
        if (!simulation.check(state, step.goalId).reached) note("la dimostrazione non raggiunge l'obiettivo");
      }
    }
    const saved = JSON.stringify(state);
    if (report && JSON.stringify(JSON.parse(saved)) !== saved)
      problems.push(`simulations/${simulation.id}: stato non salvabile`);
    return saved;
  };
  if (run(true) !== run(false))
    problems.push(`simulations/${simulation.id}: due prove uguali danno risultati diversi`);
  return problems;
}
