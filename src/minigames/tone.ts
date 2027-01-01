// Le note dei giochi, sintetizzate qui: nessun file in più nel gioco.

export function createTones(volume: () => number) {
  let context: AudioContext | null = null;
  return {
    play(hz: number, seconds: number): void {
      const level = volume();
      if (level <= 0 || typeof AudioContext === 'undefined') return;
      context ??= new AudioContext();
      const start = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(level * 0.3, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + seconds + 0.02);
    },
    dispose(): void {
      context?.close().catch(() => {});
      context = null;
    },
  };
}
