import type { Plugin } from 'vite';

export function encode(bytes: Uint8Array): string;
export function decode(text: string, size: number, forbidden: number[], first: number): Uint8Array;
export function dense(html: string): string;
export const densePage: Plugin;
