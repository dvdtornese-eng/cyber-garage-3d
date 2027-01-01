// Note e fruscio dei giochi, sintetizzati qui: nessun file in più nel gioco.

export function createTones(volume: () => number) {
  let context: AudioContext | null = null;
  let hiss: GainNode | null = null;

  function audio(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    context ??= new AudioContext();
    return context;
  }

  /** Due secondi di rumore in cerchio, filtrato come una radio fuori stazione. */
  function createHiss(output: AudioContext): GainNode {
    const buffer = output.createBuffer(1, output.sampleRate * 2, output.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = output.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = output.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.6;
    const gain = output.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(output.destination);
    source.start();
    return gain;
  }

  return {
    play(hz: number, seconds: number): void {
      const level = volume();
      const output = level > 0 ? audio() : null;
      if (!output) return;
      const start = output.currentTime;
      const oscillator = output.createOscillator();
      const gain = output.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(level * 0.3, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      oscillator.connect(gain).connect(output.destination);
      oscillator.start(start);
      oscillator.stop(start + seconds + 0.02);
    },
    noise(amount: number): void {
      const level = Math.max(0, Math.min(1, amount)) * volume();
      if (!hiss) {
        const output = level > 0 ? audio() : null;
        if (!output) return;
        hiss = createHiss(output);
      }
      hiss.gain.setTargetAtTime(level * 0.12, context!.currentTime, 0.05);
    },
    dispose(): void {
      context?.close().catch(() => {});
      context = null;
      hiss = null;
    },
  };
}
