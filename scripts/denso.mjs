// Nel file unico modelli, immagini e suoni stanno dentro stringhe. In base64 pesano un terzo in più: qui ogni carattere
// porta 7 bit e l'aggiunta scende a un quinto. Alla partenza ogni stringa torna un file in memoria, con il suo indirizzo.

import { gzipSync } from 'node:zlib';

/** Caratteri che in una stringa dentro una pagina non possono stare: al loro posto quelli da U+00C0. */
const FORBIDDEN = [0, 10, 13, 34, 60, 92];
const FIRST = 0xc0;

export function encode(bytes) {
  const out = Buffer.alloc(Math.ceil((bytes.length * 8) / 7) * 2);
  let size = 0;
  let bits = 0;
  let count = 0;
  const put = (code) => {
    const at = FORBIDDEN.indexOf(code);
    size = at < 0 ? out.writeUInt8(code, size) : size + out.write(String.fromCharCode(FIRST + at), size);
  };
  for (const byte of bytes) {
    bits |= byte << count;
    for (count += 8; count >= 7; count -= 7) {
      put(bits & 127);
      bits >>= 7;
    }
  }
  if (count) put(bits);
  return out.toString('utf8', 0, size);
}

/** Gira nella pagina: non può usare niente di questo file. */
export function decode(text, forbidden, first) {
  const bytes = new Uint8Array((text.length * 7) >> 3);
  let bits = 0;
  let count = 0;
  let at = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bits |= (code < 128 ? code : forbidden[code - first]) << count;
    count += 7;
    if (count < 8) continue;
    bytes[at++] = bits;
    bits >>= 8;
    count -= 8;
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
const __read=(text)=>decode(text,${JSON.stringify(FORBIDDEN)},${FIRST});
const __files=[${files.map((file) => `"${file}"`).join(',')}];
const __file=(i,type)=>URL.createObjectURL(new Blob([__read(__files[i])],{type}));</script>`;
  const open = (code) => `<script type="module">
const code=new Blob([__read("${encode(gzipSync(code, { level: 9 }))}")]).stream().pipeThrough(new DecompressionStream('gzip'));
const script=document.createElement('script');
script.type='module';
script.textContent=await new Response(code).text();
document.head.append(script);</script>`;
  return html
    .replace(
      /([`"'])data:([\w/.+-]+);base64,([\w+/=]+)\1/g,
      (_, _quote, type, base64) =>
        `__file(${files.push(encode(Buffer.from(base64, 'base64'))) - 1},"${type}")`,
    )
    .replace(/<script type="module"[^>]*>([^]*?)<\/script>/, (_, code) => `${list()}\n${open(code)}`);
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
