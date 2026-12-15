// Short, dry key sounds and a few pitched cues. All audio belongs to the 3D view.
export function makeSounds(root: HTMLElement) {
  const button = root.querySelector<HTMLButtonElement>('.sound')!;
  const preference = 'world-sound';
  let enabled = true;
  try {
    enabled = localStorage.getItem(preference) !== 'off';
  } catch {
    // Storage can be blocked. The switch still works for this page.
  }

  let audio: AudioContext | undefined;
  let output: GainNode;
  let noise: AudioBuffer;
  function syncButton() {
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Mute sound effects' : 'Enable sound effects';
  }
  button.hidden = !window.AudioContext;
  syncButton();

  // Create a single context inside a user gesture. Touch browsers may only
  // allow audio on release, or require another gesture after an interruption.
  function unlock() {
    if (!enabled || button.hidden) return;
    if (!audio) {
      try {
        audio = new AudioContext();
      } catch (error) {
        console.warn('World audio unavailable', error);
        button.hidden = true;
        return;
      }
      output = audio.createGain();
      output.connect(audio.destination);
      noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.06), audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audio.state !== 'running') {
      void audio.resume().catch((error) => console.warn('World audio could not resume', error));
    }
  }
  root.addEventListener('pointerdown', unlock, true);
  root.addEventListener('pointerup', unlock, true);
  root.addEventListener('touchend', unlock, { passive: true, capture: true });
  window.addEventListener('keydown', unlock, true);

  button.onclick = (event) => {
    // Pointer users should still be able to jump with Space after toggling.
    if (event.detail) button.blur();
    enabled = !enabled;
    syncButton();
    try {
      localStorage.setItem(preference, enabled ? 'on' : 'off');
    } catch {
      // Keep the in-memory setting.
    }
    unlock();
    if (audio) output.gain.setTargetAtTime(Number(enabled), audio.currentTime, 0.004);
    if (enabled) tap(540, 0.07);
  };

  function envelope(ctx: AudioContext, at: number, duration: number, volume: number) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.connect(output);
    return gain;
  }

  function tone(from: number, to: number, duration: number, volume: number, delay = 0) {
    if (!enabled || !audio || document.hidden) return;
    const at = audio.currentTime + delay;
    const voice = audio.createOscillator();
    voice.frequency.setValueAtTime(from, at);
    voice.frequency.exponentialRampToValueAtTime(to, at + duration * 0.6);
    voice.connect(envelope(audio, at, duration, volume));
    voice.start(at);
    voice.stop(at + duration);
  }

  // A plastic click has both a short noisy attack and a hollow resonant body.
  function tap(pitch: number, volume: number) {
    if (!enabled || !audio || document.hidden) return;
    const at = audio.currentTime;
    const click = audio.createBufferSource();
    click.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950 + pitch * 3;
    click.connect(filter).connect(envelope(audio, at, 0.045, volume * 1.6));
    click.start(at);
    tone(pitch, pitch * 0.55, 0.09, volume);
  }

  let stride = 0;
  let alternate = false;
  return {
    click: () => tap(620, 0.06),
    walk(distance: number, giant: boolean, impact: boolean) {
      const interval = giant ? 4.8 : 3.3;
      if (impact) {
        stride = interval;
        return;
      }
      // On the first joystick drag, audio may stay suspended until release.
      if (!distance || audio?.state !== 'running') {
        stride = 0;
        return;
      }
      stride -= distance;
      if (stride > 0) return;
      stride += interval;
      alternate = !alternate;
      tap((alternate ? 310 : 360) * (giant ? 0.45 : 1), giant ? 0.065 : 0.028);
    },
    jump(giant: boolean) {
      const pitch = giant ? 150 : 340;
      tone(pitch, pitch * 2.4, 0.2, 0.075);
    },
    land(giant: boolean) {
      tap(giant ? 155 : 265, 0.085);
      if (giant) tone(135, 48, 0.45, 0.19);
    },
    section(open: boolean) {
      tone(open ? 392 : 523, open ? 523 : 330, 0.19, 0.055);
      if (open) tone(784, 784, 0.22, 0.033, 0.06);
    },
    project(direction: number) {
      tap(direction > 0 ? 520 : 390, 0.09);
      tone(direction > 0 ? 784 : 587, 523, 0.1, 0.04, 0.035);
    },
    caps(on: boolean) {
      tap(180, 0.11);
      tone(on ? 130 : 523, on ? 523 : 130, 0.48, 0.095);
    },
  };
}
