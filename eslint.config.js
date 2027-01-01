import tseslint from 'typescript-eslint';

// La logica resta indipendente dal rendering: si prova senza WebGL.
const PURE = [
  'src/contracts/**',
  'src/content/**',
  'src/simulation/**',
  'src/activities/logic/**',
  'src/npc/logic/**',
];

export default tseslint.config(
  { ignores: ['dist', 'dist-portable', 'node_modules', '.claude'] },
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  {
    files: PURE,
    ignores: ['src/contracts/runtime.ts', 'src/contracts/minigame.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['three', 'three/*'] }] },
  },
);
