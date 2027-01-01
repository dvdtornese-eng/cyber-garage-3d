// Conta i contenuti del gioco scritti in docs/catalogo.tsv: node scripts/catalogo.mjs
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TIPI = ['guidata', 'caso', 'prova', 'sfida', 'favore', 'scoperta', 'gioco', 'oggetto', 'corso'];

export function leggi(file = new URL('../docs/catalogo.tsv', import.meta.url)) {
  const [testa, ...righe] = readFileSync(file, 'utf8').trim().split('\n');
  const nomi = testa.split('\t');
  return righe.map((riga) => {
    const celle = riga.split('\t');
    return Object.fromEntries(nomi.map((nome, i) => [nome, celle[i] ?? '']));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const voci = leggi();
  for (const tipo of TIPI) console.log(tipo, voci.filter((voce) => voce.tipo === tipo).length);
}
