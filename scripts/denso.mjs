// Nel file unico modelli, immagini e suoni stanno dentro stringhe. In base64 pesano un terzo in più: qui ogni byte della
// pagina porta 7 bit e l'aggiunta scende a un settimo. Alla partenza ogni stringa torna un file in memoria.

import { gzipSync } from 'node:zlib';

/**
 * Caratteri che in una stringa dentro una pagina non possono stare. Al loro posto ce n'è uno da due byte, da U+00C0 in
 * poi, che dice quale manca e porta con sé anche i 7 bit che vengono dopo: così nessun byte va sprecato.
 */
const FORBIDDEN = [0, 10, 13, 34, 60, 92];
const FIRST = 0xc0;

export function encode(bytes) {
  const out = Buffer.alloc(Math.ceil((bytes.length * 8) / 7) * 2);
  let size = 0;
  let bits = 0;
  let count = 0;
  let missing = -1;
  const put = (code) => {
    if (missing >= 0) {
      size += out.write(String.fromCharCode(FIRST + missing * 128 + code), size);
      missing = -1;
      return;
    }
    missing = FORBIDDEN.indexOf(code);
    if (missing < 0) size = out.writeUInt8(code, size);
  };
  for (const byte of bytes) {
    bits |= byte << count;
    for (count += 8; count >= 7; count -= 7) {
      put(bits & 127);
      bits >>= 7;
    }
  }
  if (count) put(bits);
  // In fondo può mancare il compagno: lo zero in più la lettura lo scarta.
  if (missing >= 0) put(0);
  return out.toString('utf8', 0, size);
}

/** Gira nella pagina: non può usare niente di questo file. */
export function decode(text, size, forbidden, first) {
  const bytes = new Uint8Array(size);
  let bits = 0;
  let count = 0;
  let at = 0;
  const take = (code) => {
    bits |= code << count;
    count += 7;
    if (count < 8) return;
    bytes[at++] = bits;
    bits >>= 8;
    count -= 8;
  };
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 128) take(code);
    else {
      take(forbidden[(code - first) >> 7]);
      take((code - first) & 127);
    }
  }
  return bytes;
}

/**
 * Riscrive la pagina: ogni `data:` in base64 diventa testo denso e il codice del gioco, che scritto per esteso pesa quasi
 * tre volte tanto, parte da una copia compressa. Il modulo che lo apre aspetta la pagina intera, come faceva il gioco.
 */
export function dense(html) {
  const files = [];
  const list = () => `<script>${decode}
const __read=(text,size)=>decode(text,size,${JSON.stringify(FORBIDDEN)},${FIRST});
const __files=[${files.map(({ text, size }) => `["${text}",${size}]`).join(',')}];
const __file=(i,type)=>URL.createObjectURL(new Blob([__read(...__files[i])],{type}));</script>`;
  const open = (code) => `<script type="module">
const code=new Blob([__read("${encode(code)}",${code.length})]).stream().pipeThrough(new DecompressionStream('gzip'));
const script=document.createElement('script');
script.type='module';
script.textContent=await new Response(code).text();
document.head.append(script);</script>`;
  return html
    .replace(/([`"'])data:([\w/.+-]+);base64,([\w+/=]+)\1/g, (_, _quote, type, base64) => {
      const bytes = Buffer.from(base64, 'base64');
      return `__file(${files.push({ text: encode(bytes), size: bytes.length }) - 1},"${type}")`;
    })
    .replace(
      /<script type="module"[^>]*>([^]*?)<\/script>/,
      (_, code) => `${list()}\n${open(gzipSync(code, { level: 9 }))}`,
    );
}

/** Plugin del file unico: va dopo quello che mette tutto nella pagina. */
export const densePage = {
  name: 'pagina-densa',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      for (const file of Object.values(bundle))
        if (file.fileName.endsWith('.html')) file.source = dense(String(file.source));
    },
  },
};
