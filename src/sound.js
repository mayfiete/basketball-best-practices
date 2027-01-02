// The workout's voice and beeps
function makeSound() {
  let on = true, audio;
  const session = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* not on this phone */ } };
  const sound = {
    get on() { return on; },
    // An iPhone on silent mutes beeps unless the page says it's playing something, which works from iOS 17.
    // A call, a video or a locked screen also puts the beeps to sleep, so this runs every time the clock starts.
    wake() {
      if (!on) return;
      session('playback');
      try { audio ||= new AudioContext(); audio.resume()?.catch(() => {}); } catch { /* no beeps on this one */ }
    },
    rest() { session('auto'); }, // the phone's own music can play again
    beep(pitch, long = .12) {
      if (!on || !audio) return;
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.frequency.value = pitch; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + long);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + long);
    },
    speak(words) {
      if (!('speechSynthesis' in globalThis)) return;
      speechSynthesis.cancel();
      if (on && words) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(words), { lang: 'en-US' }));
    },
    toggle() {
      on = !on;
      if (on) sound.wake(); else { sound.speak(''); sound.rest(); }
    },
  };
  return sound;
}
