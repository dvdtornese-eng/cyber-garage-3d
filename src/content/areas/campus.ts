import type { AreaDefinition, Collider } from '../../contracts';

type Point = readonly [x: number, z: number];

/** Pianta della piazza: la scena (src/world/campus) e gli ostacoli nascono dagli stessi numeri. */
export const layout = {
  /** Fronte dell'edificio del garage; il corpo arriva fino a `back`. */
  garage: { front: -19, back: -29, width: 26 },
  globe: [-9, -6] as Point,
  fountain: [10, 2] as Point,
  lounge: { center: [-14, 9] as Point, size: [10, 8] as Point },
  /** Panchine lunghe lungo Z, rivolte verso il viale. */
  benches: [
    [6, 10],
    [-6, 3],
    [6, -8],
  ] as const satisfies readonly Point[],
  /** Lampioni con stendardo, lontani 5 m dal centro di globo e fontana. */
  posts: [
    [-5, 12],
    [-5, 6],
    [-5, -1],
    [-5, -11.5],
    [5, 12],
    [5, 5],
    [5, -3],
    [5, -12.5],
  ] as const satisfies readonly Point[],
  /** Tavolini e sedute, relativi al centro della zona relax. */
  tables: [
    [-2.6, -1.6],
    [2.4, -1.4],
    [0, 2.1],
  ] as const satisfies readonly Point[],
  sofas: [
    [-4.3, 1.4, 0.9, 2.6],
    [3.9, 2.4, 0.9, 2.2],
  ] as const,
  pergolaPosts: [
    [-4.7, -3.7],
    [4.7, -3.7],
    [-4.7, 3.7],
    [4.7, 3.7],
  ] as const satisfies readonly Point[],
  /** Fioriere con arbusti: centro e misure. */
  planters: [
    [-9, -17.6, 6, 1.4],
    [9, -17.6, 6, 1.4],
    [13, -12, 4, 1.6],
    [-14, -13, 4, 1.6],
    [13, 13, 4, 1.6],
    [-9, 17.5, 5, 1.2],
    [9, 17.5, 5, 1.2],
  ] as const,
  /** Cose nascoste: scoperte e giochi. Scena, ostacoli ed etichette partono da questi punti. */
  secrets: {
    /** Sgabello con la vecchia radio, oltre il capo della panchina di Tullio. */
    radio: [6, -5.7] as Point,
    /** La bici appoggiata al lampione, con la catena giù. */
    bike: [-4.66, 6.12] as Point,
    /** Dove BYTE saltella sulla canalina, dopo che la si è seguita. */
    drainByte: [-2, 8.6] as Point,
    /** Schermo del portatile lasciato acceso sulla pedana a est. */
    laptop: { x: 24.14, z: 10.66, turn: 2.2 },
    /** Accanto alla sedia che guarda la fila di lampadine, sotto la pergola. */
    pergola: [-13.3, 7.9] as Point,
    /** La pista al neon: parte sul fianco est del Garage e finisce sotto il circuito, sul retro. */
    neon: [
      [13.8, -23],
      [13.8, -30],
      [-2.9, -30],
    ] as const satisfies readonly Point[],
    /** Segno per terra sotto la ronda del drone. */
    droneMark: [9, -5] as Point,
    notebook: [5.9, 10.4] as Point,
    /** L'antenna appoggiata dietro la panchina di Tullio: da lì comincia la caccia al segnale. */
    antenna: [7.25, -9.15] as Point,
    /** L'albero più largo del boschetto, e il cesto rimasto al suo piede. */
    bigTree: [21, -10] as Point,
    seedBasket: [19.9, -10.5] as Point,
    /** Il primo totem del viale, quello con la mappa: lo schermo guarda chi arriva. */
    totem: [-5, 12] as Point,
    /** Il banchetto col vaso di Nives, fuori dal suo giro delle piante, e la quota del piano. */
    pot: [-11.5, 1.5] as Point,
    potTable: 0.52,
  },
  /** Rastrelliere con le biciclette: centro, per tre posti lungo X. */
  bikes: [
    [18.7, -1],
    [-18.8, -8],
  ] as const satisfies readonly Point[],
  /** Muretti al bordo dei prati, con varchi per passare. */
  walls: [
    // I due più vicini al Garage si fermano prima del muro: più lunghi entrerebbero nelle stanze viste da dentro.
    [17.2, -16.5, 0.5, 7],
    [17.2, -4, 0.5, 10],
    [17.2, 12, 0.5, 12],
    [-20.2, -16.5, 0.5, 7],
    [-20.2, -3, 0.5, 12],
    [-20.2, 19, 0.5, 8],
  ] as const,
  /** Alberi dentro i confini: x, z, scala. */
  trees: [
    [20, -24, 1.1],
    [25, -18, 1],
    [21, -10, 1.2],
    [27, -6, 0.9],
    [23, 1, 1.15],
    [20, 8, 0.95],
    [27, 11, 1.2],
    [22, 18, 1.05],
    [27, 24, 1],
    [19, 26, 1.1],
    [-23, -24, 1],
    [-27, -15, 1.2],
    [-23, -8, 1.05],
    [-26, 1, 0.95],
    [-23, 9, 1.15],
    [-27, 17, 1],
    [-23, 24, 1.2],
    [-16, 22, 1],
    [14, 23, 0.95],
    [-17, -23, 1.15],
    [17, -24, 1],
  ] as const,
};

const circle = ([x, z]: Point, radius: number): Collider => ({ kind: 'circle', center: [x, z], radius });
const box = (x: number, z: number, w: number, d: number): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

const { garage, lounge } = layout;
const [lx, lz] = lounge.center;

const colliders: Collider[] = [
  box(0, (garage.front + garage.back) / 2 - 0.5, garage.width, garage.front - garage.back - 1),
  // Ali della facciata ai lati dell'ingresso arretrato, e i fianchi del portale.
  box(-7.9, -19.5, 10.2, 1),
  box(7.9, -19.5, 10.2, 1),
  box(-3.2, -18.7, 0.9, 1),
  box(3.2, -18.7, 0.9, 1),
  circle(layout.globe, 3),
  circle(layout.fountain, 3.2),
  circle(layout.secrets.radio, 0.25),
  box(layout.secrets.pot[0], layout.secrets.pot[1], 0.8, 0.52),
  circle([layout.secrets.antenna[0] - 0.4, layout.secrets.antenna[1]], 0.2),
  circle(layout.secrets.seedBasket, 0.25),
  ...layout.bikes.map(([x, z]) => box(x, z, 2.5, 1.3)),
  ...layout.benches.map(([x, z]) => box(x, z, 0.8, 2.2)),
  ...layout.posts.map((p) => circle(p, 0.25)),
  ...layout.pergolaPosts.map(([x, z]) => circle([lx + x, lz + z], 0.2)),
  ...layout.tables.map(([x, z]) => circle([lx + x, lz + z], 1.15)),
  ...layout.sofas.map(([x, z, w, d]) => box(lx + x, lz + z, w, d)),
  ...[...layout.planters, ...layout.walls].map(([x, z, w, d]) => box(x, z, w, d)),
  ...layout.trees.map(([x, z, s]) => circle([x, z], 0.4 * s)),
];

const at = ([x, z]: Point): [number, number, number] => [x, 0, z];

/** Dove sta il robot delle consegne: la piazza lo aggiorna mentre si muove (src/world/campus/life.ts). */
export const roverSpot: [number, number, number] = [8.5, 0, -15.6];

export default {
  id: 'campus',
  nameKey: 'area.campus',
  // Dietro il Garage si arriva fino al cordolo della strada di servizio: lì corre la pista al neon.
  bounds: { min: [-30, -31], max: [30, 30] },
  spawns: {
    default: { position: [0, 0, 14], heading: Math.PI },
    'from-garage': { position: [0, 0, -14], heading: 0 },
  },
  colliders,
  interactables: [
    {
      id: 'garage-door',
      labelKey: 'station.garage-door',
      position: [0, 0, -17],
      // Chi esce dal garage arriva appena fuori dal raggio: niente etichetta addosso.
      radius: 2.6,
      labelHeight: 2.6,
      highlightNode: 'garage-door',
      availability: 'ready',
      actions: [{ labelKey: 'action.enter', kind: 'travel', areaId: 'garage', spawnId: 'default' }],
    },
    {
      id: 'tullio-radio',
      labelKey: 'station.tullio-radio',
      position: at(layout.secrets.radio),
      radius: 1.6,
      labelHeight: 1.1,
      availability: 'ready',
      secret: true,
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'radio-tuner' }],
    },
    {
      // L'antenna appoggiata alla panchina di Tullio: si cerca chi trasmette in piazza.
      id: 'signal-antenna',
      labelKey: 'station.signal-antenna',
      position: at(layout.secrets.antenna),
      radius: 1.4,
      labelHeight: 1.2,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'minigame-done', minigameId: 'radio-tuner' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'caccia-al-segnale' }],
    },
    {
      // Il totem con la mappa: manca un tassello, e il resto è in disordine.
      id: 'totem-map',
      labelKey: 'station.totem-map',
      position: at(layout.secrets.totem),
      radius: 1.4,
      labelHeight: 2.4,
      availability: 'ready',
      secret: true,
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'il-totem-scombinato' }],
    },
    {
      // La fontana: il gioco si apre solo dopo che i getti hanno fatto la loro domanda.
      id: 'fountain-jets',
      labelKey: 'station.fountain-jets',
      position: at(layout.fountain),
      radius: 4.3,
      labelHeight: 1.9,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'la-fontana-chiede' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'getti-a-tempo' }],
    },
    {
      // La bici appoggiata al lampione: prima le si rimette la catena, poi ci si gioca. Il gioco sta per
      // primo: a sblocchi aperti le due postazioni ci sono insieme, e deve vincere quella che fa giocare.
      id: 'leaning-bike',
      labelKey: 'station.leaning-bike',
      position: at(layout.secrets.bike),
      radius: 1.4,
      labelHeight: 1.3,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'la-catena-caduta' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'cambia-marcia' }],
    },
    {
      id: 'fallen-chain',
      labelKey: 'station.fallen-chain',
      position: at(layout.secrets.bike),
      radius: 1.4,
      labelHeight: 1.3,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'la-catena-caduta' } }],
      actions: [{ labelKey: 'action.chain', kind: 'discover', discoveryId: 'la-catena-caduta' }],
    },
    {
      // A metà canalina: BYTE aspetta lì chi l'ha seguita tutta.
      id: 'drain-byte',
      labelKey: 'station.drain-byte',
      position: at(layout.secrets.drainByte),
      radius: 1.4,
      labelHeight: 1.2,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'la-canalina' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'salta-la-canalina' }],
    },
    {
      // Il robot delle consegne: si rigioca da lui, dovunque si sia fermato.
      id: 'delivery-rover',
      labelKey: 'station.delivery-rover',
      position: roverSpot,
      radius: 2.6,
      labelHeight: 1.3,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'il-giro-del-robot' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'una-linea-sola' }],
    },
    {
      // Sotto la pergola: la prima volta ci si siede e si scopre che mezza fila è spenta.
      id: 'pergola-seat',
      labelKey: 'station.pergola-seat',
      position: at(layout.secrets.pergola),
      radius: 1.4,
      labelHeight: 1.2,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'la-fila-spenta' } }],
      actions: [{ labelKey: 'action.sit', kind: 'discover', discoveryId: 'la-fila-spenta' }],
    },
    {
      id: 'pergola-string',
      labelKey: 'station.pergola-string',
      position: at(layout.secrets.pergola),
      radius: 1.4,
      labelHeight: 1.2,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'la-fila-spenta' }],
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'la-lampadina-colpevole' },
        { labelKey: 'action.sit', kind: 'discover', discoveryId: 'la-fila-spenta' },
      ],
    },
    {
      // L'ultimo nodo della pista: il circuito sul retro aspetta la luce.
      id: 'neon-node',
      labelKey: 'station.neon-node',
      position: at(layout.secrets.neon[2]),
      radius: 1.5,
      labelHeight: 1.1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'la-pista-al-neon' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'il-labirinto-di-luce' }],
    },
    {
      // Il vaso col sensore. Sta davanti all'altra voce: con tutto aperto è lei che deve rispondere.
      id: 'nives-pot-drip',
      labelKey: 'station.nives-pot',
      position: at(layout.secrets.pot),
      radius: 1.4,
      labelHeight: 1.1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'il-vaso-in-prestito' }],
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'la-goccia-giusta' },
        { labelKey: 'action.peek', kind: 'discover', discoveryId: 'il-vaso-in-prestito' },
      ],
    },
    {
      // La prima volta si legge il biglietto di Nives.
      id: 'nives-pot',
      labelKey: 'station.nives-pot',
      position: at(layout.secrets.pot),
      radius: 1.4,
      labelHeight: 1.1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'il-vaso-in-prestito' } }],
      actions: [{ labelKey: 'action.peek', kind: 'discover', discoveryId: 'il-vaso-in-prestito' }],
    },
    {
      id: 'lawn-laptop',
      labelKey: 'station.lawn-laptop',
      position: at([layout.secrets.laptop.x, layout.secrets.laptop.z]),
      radius: 1.6,
      labelHeight: 0.6,
      availability: 'ready',
      secret: true,
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'soft-landing' }],
    },
    {
      // La stampa che il drone lascia cadere sul segno: da lì si cerca il punto dello scatto.
      id: 'dropped-print',
      labelKey: 'station.dropped-print',
      position: at(layout.secrets.droneMark),
      radius: 1.3,
      labelHeight: 0.6,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'il-drone-in-ronda' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'la-foto-giusta' }],
    },
    {
      // Il cesto sotto il grande albero: si gioca dopo essere rimasti fermi lì.
      id: 'seed-basket',
      labelKey: 'station.seed-basket',
      position: at(layout.secrets.seedBasket),
      radius: 1.5,
      labelHeight: 0.9,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'sotto-il-grande-albero' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'semi-nel-vento' }],
    },
    {
      id: 'pixel-notebook',
      labelKey: 'station.pixel-notebook',
      position: at(layout.secrets.notebook),
      radius: 1.4,
      labelHeight: 0.8,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'il-quaderno-di-pixel' } }],
      actions: [{ labelKey: 'action.peek', kind: 'discover', discoveryId: 'il-quaderno-di-pixel' }],
    },
    {
      id: 'pixel-drawing',
      labelKey: 'station.pixel-drawing',
      position: at(layout.secrets.notebook),
      radius: 1.4,
      labelHeight: 0.8,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'il-quaderno-di-pixel' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'il-filo-di-pixel' }],
    },
  ],
  npcIds: ['pixel', 'nives', 'tullio', 'miro', 'amal'],
} satisfies AreaDefinition;
