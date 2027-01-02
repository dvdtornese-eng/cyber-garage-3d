import type { ActivityDefinition } from '../../contracts';

export default {
  id: 'untouched-original',
  version: 1,
  subject: 'forensics',
  titleKey: 'niente-sparisce.untouched-original.title',
  summaryKey: 'niente-sparisce.untouched-original.summary',
  level: 'basic',
  minutes: 6,
  simulationId: 'copy',
  setup: {
    original: 'Torno alle 5',
    copy: '',
    blocked: false,
    prints: {
      original: '',
      copy: '',
    },
    compared: '',
  },
  stationId: 'copy-bench',
  learnedKeys: [
    'niente-sparisce.untouched-original.learned.1',
    'niente-sparisce.untouched-original.learned.2',
    'niente-sparisce.untouched-original.learned.3',
  ],
  modules: [
    {
      id: 'modulo-1',
      titleKey: 'niente-sparisce.untouched-original.module.title',
      objectiveKey: 'niente-sparisce.untouched-original.objective',
      steps: [
        {
          id: 'blocca',
          instructionKey: 'niente-sparisce.untouched-original.blocca.task',
          hintKeys: ['niente-sparisce.untouched-original.blocca.hint'],
          goalId: 'blocked',
          actionTypes: ['block', 'edit-original'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'block',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.untouched-original.blocca.why',
            },
          ],
          successKey: 'niente-sparisce.untouched-original.blocca.done',
        },
        {
          id: 'copia',
          instructionKey: 'niente-sparisce.untouched-original.copia.task',
          hintKeys: ['niente-sparisce.untouched-original.copia.hint'],
          goalId: 'copied',
          actionTypes: ['copy', 'edit-original'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'copy',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.untouched-original.copia.why',
            },
          ],
          successKey: 'niente-sparisce.untouched-original.copia.done',
        },
        {
          id: 'impronte',
          instructionKey: 'niente-sparisce.untouched-original.impronte.task',
          hintKeys: ['niente-sparisce.untouched-original.impronte.hint'],
          goalId: 'printed',
          actionTypes: ['print', 'edit-original'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'print',
                on: 'original',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'print',
                on: 'copy',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.untouched-original.impronte.why',
            },
          ],
          successKey: 'niente-sparisce.untouched-original.impronte.done',
        },
        {
          id: 'confronta',
          instructionKey: 'niente-sparisce.untouched-original.confronta.task',
          hintKeys: ['niente-sparisce.untouched-original.confronta.hint'],
          goalId: 'matched',
          actionTypes: ['print', 'compare', 'edit-original'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'compare',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.untouched-original.confronta.why',
            },
          ],
          successKey: 'niente-sparisce.untouched-original.confronta.done',
        },
        {
          id: 'cambia',
          instructionKey: 'niente-sparisce.untouched-original.cambia.task',
          hintKeys: ['niente-sparisce.untouched-original.cambia.hint'],
          goalId: 'changed',
          actionTypes: ['change', 'print', 'compare', 'edit-original'],
          demo: [
            {
              kind: 'action',
              action: {
                type: 'change',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'print',
                on: 'copy',
              },
            },
            {
              kind: 'action',
              action: {
                type: 'compare',
              },
            },
            {
              kind: 'say',
              textKey: 'niente-sparisce.untouched-original.cambia.why',
            },
          ],
          successKey: 'niente-sparisce.untouched-original.cambia.done',
        },
      ],
    },
  ],
} satisfies ActivityDefinition;
