// Musiche originali di Cyber Garage e toni melodici, scritti come note. Li suona generate.mjs con un soundfont.
// Un accordo per battuta di quattro movimenti; una riga di melodia per battuta: [movimento, durata, nota MIDI].

const chord = (bass, ...notes) => ({ bass, notes });

/** Programmi General MIDI; volume, posizione (0 sinistra, 127 destra) e riverbero di ogni parte. */
const part = (program, volume, pan, reverb) => ({ program, volume, pan, reverb });

export const MUSIC = {
  // Piazza: do maggiore, aperta e serena.
  'music-campus': {
    bpm: 84,
    parts: {
      pad: part(89, 58, 64, 70),
      arpeggio: part(24, 74, 42, 55),
      melody: part(11, 92, 82, 75),
      bass: part(32, 78, 64, 25),
    },
    arpeggio: [0, 1, 2, 3, 2, 1],
    drums: false,
    chords: [
      chord(36, 60, 64, 67, 71),
      chord(33, 57, 60, 64, 67),
      chord(41, 57, 60, 65, 69),
      chord(43, 59, 62, 67, 69),
      chord(36, 60, 64, 67, 71),
      chord(40, 59, 62, 64, 67),
      chord(41, 57, 60, 65, 69),
      chord(43, 59, 62, 65, 67),
      chord(33, 57, 60, 64, 67),
      chord(41, 57, 60, 64, 65),
      chord(40, 55, 60, 64, 67),
      chord(38, 57, 60, 62, 65),
      chord(41, 57, 60, 64, 65),
      chord(40, 55, 59, 62, 64),
      chord(38, 57, 60, 62, 65),
      chord(43, 55, 60, 62, 65),
    ],
    melody: [
      [
        [0, 1.5, 76],
        [2, 1, 79],
      ],
      [
        [0, 2, 72],
        [3, 1, 74],
      ],
      [
        [0, 1.5, 77],
        [1.5, 0.5, 76],
        [2, 2, 72],
      ],
      [[0, 3, 74]],
      [
        [0, 1.5, 79],
        [2, 1, 76],
        [3, 1, 74],
      ],
      [
        [0, 2, 71],
        [2, 2, 74],
      ],
      [
        [0, 1, 72],
        [1, 1, 76],
        [2, 2, 77],
      ],
      [[0, 4, 74]],
      [
        [1, 1, 72],
        [2, 1, 76],
        [3, 1, 81],
      ],
      [
        [0, 3, 79],
        [3, 1, 77],
      ],
      [
        [0, 1.5, 76],
        [2, 2, 72],
      ],
      [
        [0, 1, 74],
        [1, 1, 77],
        [2, 2, 81],
      ],
      [
        [0, 2, 79],
        [2, 1, 76],
        [3, 1, 77],
      ],
      [[0, 3, 74]],
      [
        [0.5, 1, 72],
        [1.5, 1, 74],
        [2.5, 1.5, 77],
      ],
      [
        [0, 2, 74],
        [2, 1.5, 71],
      ],
    ],
  },
  // Garage: re dorico, un passo leggero da officina.
  'music-garage': {
    bpm: 92,
    parts: {
      pad: part(4, 60, 52, 45),
      arpeggio: part(28, 56, 36, 40),
      melody: part(11, 88, 84, 60),
      bass: part(33, 76, 64, 15),
      drums: part(40, 52, 64, 30),
    },
    arpeggio: [0, 2, 1, 3],
    drums: true,
    chords: [
      chord(38, 57, 60, 64, 65),
      chord(43, 59, 62, 65, 69),
      chord(36, 59, 60, 64, 67),
      chord(41, 57, 60, 64, 65),
      chord(38, 57, 60, 64, 65),
      chord(43, 59, 62, 65, 69),
      chord(40, 55, 59, 62, 64),
      chord(45, 55, 57, 61, 64),
      chord(41, 57, 60, 64, 65),
      chord(40, 55, 59, 62, 64),
      chord(38, 57, 60, 64, 65),
      chord(43, 55, 59, 62, 65),
      chord(36, 55, 59, 60, 64),
      chord(41, 57, 60, 64, 65),
      chord(46, 57, 58, 62, 65),
      chord(45, 55, 57, 61, 64),
    ],
    melody: [
      [
        [0.5, 0.5, 74],
        [1, 1, 77],
        [2.5, 1, 76],
      ],
      [
        [0, 1.5, 74],
        [2, 1.5, 71],
      ],
      [
        [0.5, 0.5, 72],
        [1, 1, 76],
        [2.5, 1.5, 79],
      ],
      [[0, 3, 76]],
      [
        [0.5, 0.5, 77],
        [1, 1, 81],
        [2.5, 1, 79],
      ],
      [
        [0, 1.5, 77],
        [2, 1.5, 74],
      ],
      [
        [0, 1, 71],
        [1, 1, 74],
        [2, 2, 76],
      ],
      [[0, 3, 73]],
      [
        [0, 1, 81],
        [1.5, 0.5, 79],
        [2, 2, 76],
      ],
      [
        [0.5, 1, 74],
        [2, 2, 79],
      ],
      [
        [0, 1.5, 77],
        [2, 0.5, 76],
        [2.5, 1.5, 74],
      ],
      [[0, 3, 71]],
      [
        [0.5, 0.5, 72],
        [1, 1, 74],
        [2, 2, 76],
      ],
      [
        [0, 1.5, 81],
        [2, 1.5, 77],
      ],
      [
        [0, 1, 74],
        [1, 1, 77],
        [2, 2, 81],
      ],
      [
        [0, 2, 76],
        [2, 1.5, 73],
      ],
    ],
  },
  // Attività: fa maggiore, rada e senza percussioni per non distrarre.
  'music-activity': {
    bpm: 68,
    parts: {
      pad: part(89, 50, 64, 75),
      arpeggio: part(46, 60, 46, 70),
      melody: part(0, 70, 80, 75),
      bass: part(32, 60, 64, 30),
    },
    arpeggio: [0, 2, 3],
    drums: false,
    chords: [
      chord(41, 57, 60, 64, 65),
      chord(38, 57, 60, 62, 65),
      chord(46, 57, 58, 62, 65),
      chord(36, 55, 58, 62, 64),
      chord(45, 55, 57, 60, 64),
      chord(38, 57, 60, 62, 65),
      chord(43, 55, 58, 62, 65),
      chord(36, 55, 58, 60, 65),
      chord(41, 57, 60, 64, 65),
      chord(38, 57, 60, 62, 65),
      chord(46, 57, 58, 62, 65),
      chord(36, 55, 58, 62, 64),
    ],
    melody: [
      [[2, 2, 81]],
      [],
      [
        [1, 1, 77],
        [2, 2, 74],
      ],
      [],
      [[2, 2, 76]],
      [],
      [
        [1, 1, 74],
        [2, 2, 77],
      ],
      [[0, 3, 72]],
      [
        [1, 1, 72],
        [2, 2, 76],
      ],
      [[2, 2, 74]],
      [
        [0, 2, 77],
        [2, 2, 81],
      ],
      [[0, 3, 79]],
    ],
  },
};

/** Toni melodici brevi: [secondi, durata, nota, forza 1..127], con il programma GM. */
export const CHIMES = {
  'prompt-near': {
    program: 11,
    notes: [
      [0, 0.3, 81, 70],
      [0.09, 0.45, 88, 58],
    ],
  },
  success: {
    program: 11,
    notes: [
      [0, 0.3, 72, 82],
      [0.11, 0.3, 76, 84],
      [0.22, 0.3, 79, 88],
      [0.35, 0.9, 84, 96],
    ],
  },
  'try-again': {
    program: 12,
    notes: [
      [0, 0.22, 67, 78],
      [0.17, 0.5, 64, 70],
    ],
  },
  'dialogue-line': { program: 12, notes: [[0, 0.1, 76, 60]] },
  /** Solo il bagliore che segue lo scatto vero dell'interruttore di «led-on». */
  'led-glow': {
    program: 8,
    notes: [
      [0, 0.7, 72, 66],
      [0.08, 0.7, 79, 64],
      [0.16, 0.9, 84, 66],
    ],
  },
};
