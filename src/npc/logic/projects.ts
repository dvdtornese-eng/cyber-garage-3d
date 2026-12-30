/** Il pezzo di conversazione sul progetto del gruppo, uguale per chi ci lavora. */

import type { DialogueChoice, DialogueNode, Id } from '../../contracts';
import { PROJECTS, STAGES, projectFlag, stageFlag } from './campus';

export function projectTalk(speaker: Id): { ask: DialogueChoice[]; nodes: DialogueNode[] } {
  const stages = Array.from({ length: STAGES }, (_, stage) => stage);
  return {
    ask: PROJECTS.map((project) => ({
      textKey: 'campus.ask',
      next: `project-${project}`,
      when: [{ kind: 'flag', flag: projectFlag(project) }],
    })),
    nodes: PROJECTS.flatMap((project): DialogueNode[] => [
      {
        id: `project-${project}`,
        speaker,
        animation: 'talk',
        textKey: `campus.${project}.what`,
        choices: [
          ...stages.map((stage): DialogueChoice => ({
            textKey: 'campus.progress',
            next: `project-${project}-${stage}`,
            when: [{ kind: 'flag', flag: stageFlag(stage) }],
          })),
          { textKey: 'campus.good-work', next: null },
        ],
      },
      ...stages.map((stage): DialogueNode => ({
        id: `project-${project}-${stage}`,
        speaker,
        animation: 'talk',
        textKey: `campus.${project}.stage-${stage}`,
      })),
    ]),
  };
}
