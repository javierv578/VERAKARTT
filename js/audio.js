// =========================================================
// VERA KART — audio.js
// Sonido 100% sintetizado con Web Audio API (sin archivos de audio).
// Se inicia al pulsar "¡A CORRER!" (los navegadores exigen un gesto del usuario).
// =========================================================

export class AudioFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ready = false;
    // Música de carrera (archivo audio/cancion-<personaje>.m4a). Se silencia aparte con el botón 🎵 / tecla N.
    this.musicMuted = false;
    this.music = null;
    this.musicVolume = 0.5;
  }

  // ---------- Música ----------
  _ensureMusic() {
    // Un elemento <audio> por canción (en iOS/Safari cambiar el src de uno ya usado da problemas).
    const src = this.musicSrc || 'audio/cancion-v16.m4a';
    this.tracks = this.tracks || {};
    if (!this.tracks[src]) {
      try {
        const a = new Audio(src);
        a.loop = true;
        a.preload = 'auto';
        a.setAttribute('playsinline', '');
        a.volume = this.musicVolume;
        this.tracks[src] = a;
      } catch (e) { return null; }
    }
    this.music = this.tracks[src];
    return this.music;
  }

  /** Elige la canción según el personaje: las demás se detienen. */
  setMusicTrack(src) {
    if (!src || (src === this.musicSrc && this.music)) return;
    for (const k in (this.tracks || {})) { this.tracks[k].pause(); this.tracks[k].currentTime = 0; }
    this.musicSrc = src;
    this._ensureMusic();
    this._syncMusicMute();
  }

  _syncMusicMute() {
    const m = this.muted || this.musicMuted;
    for (const k in (this.tracks || {})) this.tracks[k].muted = m;
  }

  /** Empieza (o reanuda) la canción; debe llamarse desde un gesto del usuario (botón ¡A CORRER!). */
  playMusic() {
    this._musicWanted = true;
    const a = this._ensureMusic();
    if (!a) return;
    this._syncMusicMute();
    if (!a.paused) return;
    const p = a.play();
    if (p && p.catch) p.catch((e) => { console.warn('Música bloqueada o no disponible:', e && e.message); });
  }


  pauseMusic() { this._musicWanted = false; for (const k in (this.tracks || {})) this.tracks[k].pause(); }

  stopMusic() { this._musicWanted = false; for (const k in (this.tracks || {})) { this.tracks[k].pause(); this.tracks[k].currentTime = 0; } }

  setMusicMuted(m) { this.musicMuted = m; this._syncMusicMute(); }

  init() {
    if (this.ready) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);

      // Motor: dos osciladores + filtro
      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 500;
      this.engGain = this.ctx.createGain();
      this.engGain.gain.value = 0.0;
      // Motor más realista: fundamental con dientes de sierra, sub-grave triangular, un armónico suave
      // y un "latido" de cilindros (LFO) que modula el volumen → ronroneo grave en lugar de zumbido.
      this.osc1 = this.ctx.createOscillator(); this.osc1.type = 'sawtooth';
      this.osc2 = this.ctx.createOscillator(); this.osc2.type = 'triangle';   // sub-grave
      this.osc3 = this.ctx.createOscillator(); this.osc3.type = 'square';     // armónico
      this.g1 = this.ctx.createGain(); this.g1.gain.value = 0.6;
      this.g2 = this.ctx.createGain(); this.g2.gain.value = 0.9;
      this.g3 = this.ctx.createGain(); this.g3.gain.value = 0.12;
      this.osc1.connect(this.g1); this.osc2.connect(this.g2); this.osc3.connect(this.g3);
      this.g1.connect(this.engFilter); this.g2.connect(this.engFilter); this.g3.connect(this.engFilter);
      this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
      this.lfo = this.ctx.createOscillator(); this.lfo.type = 'sine'; this.lfo.frequency.value = 18;
      this.lfoGain = this.ctx.createGain(); this.lfoGain.gain.value = 0.0015;
      this.lfo.connect(this.lfoGain); this.lfoGain.connect(this.engGain.gain);
      this.osc1.start(); this.osc2.start(); this.osc3.start(); this.lfo.start();

      // Buffer de ruido para derrape / choques / viento
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      // Ruido continuo para derrape/viento
      this.windSrc = this.ctx.createBufferSource();
      this.windSrc.buffer = this.noiseBuf; this.windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 900; this.windFilter.Q.value = 0.8;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
      this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);
      this.windSrc.start();

      this.ready = true;
    } catch (e) {
      console.warn('Audio no disponible:', e);
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.ready) this.master.gain.setTargetAtTime(m ? 0 : 0.35, this.ctx.currentTime, 0.05);
    this._syncMusicMute();
  }

  suspend() { if (this.ready) this.ctx.suspend(); this.pauseMusic(); }
  resume() { if (this.ready) this.ctx.resume(); }

  /** speedNorm 0..1.3, throttle 0..1 */
  setEngine(speedNorm, throttle, boosting, drifting, sliding) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const f = 38 + speedNorm * 105 + (boosting ? 14 : 0);          // más grave que antes
    this.osc1.frequency.setTargetAtTime(f, t, 0.08);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
    this.osc3.frequency.setTargetAtTime(f * 2.01, t, 0.08);
    this.lfo.frequency.setTargetAtTime(10 + f * 0.22, t, 0.1);       // el "latido" sube con las revoluciones
    this.engFilter.frequency.setTargetAtTime(230 + speedNorm * 780 + throttle * 260, t, 0.1);
    this.engGain.gain.setTargetAtTime((0.045 + throttle * 0.035 + speedNorm * 0.025) / 8, t, 0.1);   // 1/8 del volumen anterior
    this.lfoGain.gain.setTargetAtTime(0.0015, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.14, speedNorm * 0.06 + (drifting ? 0.07 : 0) + (sliding ? 0.05 : 0)), t, 0.1);
    this.windFilter.frequency.setTargetAtTime(drifting ? 2200 : 500 + speedNorm * 900, t, 0.1);
  }

  silenceEngine() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0, t, 0.1);
    this.lfoGain.gain.setTargetAtTime(0, t, 0.1);
    this.windGain.gain.setTargetAtTime(0, t, 0.1);
  }

  beep(freq = 440, dur = 0.25, type = 'square', vol = 0.35) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  hit(strength = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(1, 0.25 + strength * 0.08), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random()); src.stop(t + 0.3);
    this.beep(90, 0.18, 'sine', 0.5);
  }

  boost() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.55);
  }

  driftLevel(level) {
    this.beep(level >= 2 ? 1320 : 880, 0.12, 'triangle', 0.3);
  }

  lap() {
    this.beep(660, 0.12, 'triangle', 0.35);
    setTimeout(() => this.beep(990, 0.25, 'triangle', 0.35), 130);
  }

  // ---------- Fase 1: objetos y saltos ----------
  /** Caja recogida: arpegio rápido (ruleta). */
  itemGet() {
    [520, 660, 780, 1040].forEach((f, i) => setTimeout(() => this.beep(f, 0.09, 'triangle', 0.28), i * 70));
  }

  /** Uso de un objeto: turbo / proyectil / trampa / estrella. */
  itemUse(id) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (id === 'turbo') {
      this.boost();
    } else if (id === 'shell') {
      const o = this.ctx.createOscillator(); o.type = 'square';
      o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.25);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.32);
    } else if (id === 'trap') {
      this.beep(180, 0.16, 'sawtooth', 0.3);
      setTimeout(() => this.beep(120, 0.2, 'sawtooth', 0.3), 90);
    } else if (id === 'star') {
      [660, 880, 1100, 1320, 1760].forEach((f, i) => setTimeout(() => this.beep(f, 0.12, 'triangle', 0.3), i * 60));
    }
  }

  /** Despegue de una rampa. */
  jump() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.38);
  }

  /** Aterrizaje: golpe sordo proporcional a la caída. */
  land(strength = 6) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.8, 0.2 + strength * 0.04), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random()); src.stop(t + 0.26);
    this.beep(70, 0.16, 'sine', 0.45);
  }

  /** Giro por impacto (proyectil / trampa). */
  spinOut() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.7);
  }
}
