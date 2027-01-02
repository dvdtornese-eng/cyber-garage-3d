import { expect, it, vi } from 'vitest';
import { dense } from '../../scripts/denso.mjs';

it('i file nella pagina densa tornano identici, di ogni lunghezza e con ogni byte', async () => {
  const files = [0, 1, 2, 6, 7, 8, 4096].map((size) =>
    Uint8Array.from({ length: size }, (_, i) => (i * 37 + (i >> 8) * 11 + size) & 255),
  );
  files.push(
    new Uint8Array(50),
    new Uint8Array(50).fill(255),
    new Uint8Array(50).fill(92),
    new Uint8Array([0]),
  );
  const urls = files
    .filter((bytes) => bytes.length)
    .map((bytes) => `\`data:image/webp;base64,${Buffer.from(bytes).toString('base64')}\``);
  const page = dense(`<head><script type="module">out.push(${urls.join(',')})</script></head>`);
  expect(page).not.toContain('base64');

  // Il codice del gioco è compresso e negli script nessun carattere che la pagina leggerebbe in un altro modo.
  expect(page).not.toContain('out.push');
  const [reader, opener] = [...page.matchAll(/<script[^>]*>([^]*?)<\/script>/g)].map((match) => match[1]!);
  const texts = [/__files=\[(.*)\];/.exec(reader!)![1]!, /__read\("(.*)",\d+\)/.exec(opener!)![1]!];
  for (const text of texts) expect(text).not.toMatch(/[\0\r\n\\<]/);

  const blobs: Blob[] = [];
  const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    blobs.push(blob as Blob);
    return `blob:${blobs.length}`;
  });
  const script = { textContent: '' };
  const document = { createElement: () => script, head: { append() {} } };
  const AsyncFunction = (async () => {}).constructor as FunctionConstructor;
  await new AsyncFunction('document', `${reader}\n${opener}`)(document);
  expect(script.textContent).toContain('out.push');
  new Function('out', `${reader}\n${script.textContent}`)([]);
  create.mockRestore();
  expect(blobs[0]!.type).toBe('image/webp');
  const back = await Promise.all(blobs.map(async (blob) => new Uint8Array(await blob.arrayBuffer())));
  expect(back).toEqual(files.filter((bytes) => bytes.length));
});
