(function () {
  "use strict";

  class CarillonAudio {
    constructor() {
      this.context = null;
      this.master = null;
      this.muted = this.loadMutedPreference();
    }

    loadMutedPreference() {
      try {
        return window.localStorage.getItem("harpoon-carillon-muted") === "true";
      } catch (_error) {
        return false;
      }
    }

    saveMutedPreference() {
      try {
        window.localStorage.setItem("harpoon-carillon-muted", String(this.muted));
      } catch (_error) {
        // Audio remains functional when storage is unavailable.
      }
    }

    ensureContext() {
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) {
          return null;
        }

        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = this.muted ? 0 : 0.42;
        this.master.connect(this.context.destination);
      }

      if (this.context.state === "suspended") {
        this.context.resume();
      }
      return this.context;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this.saveMutedPreference();

      if (this.context && this.master) {
        const now = this.context.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(this.master.gain.value, now);
        this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.42, now + 0.08);
        if (!this.muted && this.context.state === "suspended") {
          this.context.resume();
        }
      }
    }

    toggleMuted() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    isMuted() {
      return this.muted;
    }

    playBell(frequency, duration = 1.8) {
      const context = this.ensureContext();
      if (!context) {
        return;
      }

      const start = context.currentTime;
      const partials = [
        { ratio: 1, gain: 0.38, type: "sine" },
        { ratio: 2.01, gain: 0.14, type: "triangle" },
        { ratio: 2.76, gain: 0.08, type: "sine" },
        { ratio: 4.1, gain: 0.04, type: "sine" }
      ];

      partials.forEach((partial) => {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = partial.type;
        oscillator.frequency.setValueAtTime(frequency * partial.ratio, start);
        oscillator.detune.setValueAtTime(partial.ratio === 1 ? -2 : 1.5, start);
        envelope.gain.setValueAtTime(0.0001, start);
        envelope.gain.exponentialRampToValueAtTime(partial.gain, start + 0.012);
        envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(envelope);
        envelope.connect(this.master);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.05);
      });
    }

    playWrongNote() {
      const context = this.ensureContext();
      if (!context) {
        return;
      }

      [196, 174.61].forEach((frequency, index) => {
        const start = context.currentTime + index * 0.12;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, start);
        oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.94, start + 0.28);
        envelope.gain.setValueAtTime(0.0001, start);
        envelope.gain.exponentialRampToValueAtTime(0.09, start + 0.018);
        envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
        oscillator.connect(envelope);
        envelope.connect(this.master);
        oscillator.start(start);
        oscillator.stop(start + 0.36);
      });
    }

    playVictoryChord() {
      const context = this.ensureContext();
      if (!context) {
        return;
      }

      [261.63, 329.63, 392, 523.25].forEach((frequency, index) => {
        window.setTimeout(() => this.playBell(frequency, 2.4), index * 90);
      });
    }
  }

  window.HarpoonCarillonAudio = new CarillonAudio();
})();
