// Sound, synthesized live with WebAudio: no audio files, nothing to download.
// The context only starts after a real gesture, so the screenshot scenes stay silent.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = false;
      }
    }
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context || null;
  }

  function tone(frequency, seconds, type, gainValue, when = 0, slideTo = 0) {
    const audio = ensure();
    if (!audio) return;
    const start = audio.currentTime + when;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo > 0) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  return {
    /** Unlock the context from a gesture (click or key). */
    unlock() {
      ensure();
    },
    /** A scan ping: a soft sweep downwards. */
    playScan() {
      tone(880, 0.35, 'sine', 0.08, 0, 220);
    },
    /** A discovery: two bright notes, low then high. */
    playDiscovery() {
      tone(523, 0.22, 'triangle', 0.12);
      tone(784, 0.4, 'triangle', 0.12, 0.14);
    },
    /** A refuel: a warm rising note. */
    playRefuel() {
      tone(392, 0.3, 'sine', 0.1, 0, 587);
    },
    /** A bump: a dull thud. */
    playBump() {
      tone(120, 0.18, 'square', 0.06, 0, 70);
    },
    /** A hazard alarm: two short square blips. */
    playAlarm() {
      tone(660, 0.12, 'square', 0.05);
      tone(660, 0.12, 'square', 0.05, 0.18);
    },
  };
}
