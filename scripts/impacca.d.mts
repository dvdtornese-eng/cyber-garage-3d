import type { Plugin } from 'vite';

export function pack(source: Buffer, shared?: Map<string, number>): Buffer;
export function sharedPictures(sources: Buffer[]): { places: Map<string, number>; file: Buffer };
export function packedModels(folder: string): Plugin;
