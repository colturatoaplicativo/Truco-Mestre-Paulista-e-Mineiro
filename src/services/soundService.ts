import { SoundPackId } from '../types/truco.ts';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private pack: SoundPackId = 'mesa_padrao';

  public configure(muted: boolean, pack: SoundPackId) {
    this.muted = muted;
    this.pack = pack;
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public vibrate(pattern: number | number[]) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Safe no-op on unsupported browsers
      }
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || this.pack === 'apenas_vibracao') return null;
    this.unlock();
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType, gainVal = 0.14, delay = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const packPitch =
      this.pack === 'boteco_classico' ? 0.92 : this.pack === 'cassino_suave' ? 1.08 : 1;
    osc.frequency.setValueAtTime(freq * packPitch, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(gainVal, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noiseBurst(duration: number, filterFreq: number, gainVal = 0.16) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  public playCardSnap() {
    this.vibrate(18);
    this.noiseBurst(0.09, this.pack === 'cassino_suave' ? 1600 : 1200, 0.22);
    this.tone(240, 0.06, 'triangle', 0.09);
  }

  public playTrucoSlam(label: string, isProEffect = false) {
    this.vibrate(isProEffect ? [55, 25, 95, 25, 55] : [45, 30, 85]);
    const ctx = this.getCtx();
    if (ctx) {
      // Heavy table slam sub-bass
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isProEffect ? 165 : 145, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + (isProEffect ? 0.44 : 0.32));
      gain.gain.setValueAtTime(isProEffect ? 0.52 : 0.45, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isProEffect ? 0.46 : 0.35));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (isProEffect ? 0.48 : 0.36));
      // Glass crack crisp noise
      this.noiseBurst(isProEffect ? 0.3 : 0.24, isProEffect ? 3900 : 3400, isProEffect ? 0.3 : 0.26);
      if (isProEffect) {
        // Golden lightning power chord for PRO / Creator impact
        this.tone(220, 0.24, 'sawtooth', 0.11, 0.03);
        this.tone(330, 0.28, 'triangle', 0.13, 0.06);
        this.tone(660, 0.32, 'sine', 0.1, 0.1);
      }
    }

    // Voice shout via Web Speech API with synthesized horn fallback
    if (!this.muted && this.pack !== 'apenas_vibracao') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(label.replace('!', ''));
          utter.lang = 'pt-BR';
          utter.rate = 1.15;
          utter.pitch = isProEffect ? 0.8 : 0.85;
          utter.volume = 0.92;
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fallback below
        }
      }
      this.tone(330, 0.18, 'sawtooth', 0.14, 0.06);
      this.tone(440, 0.24, 'sawtooth', 0.14, 0.16);
    }
  }

  public playTentoTick(step = 0) {
    this.vibrate(12);
    this.tone(520 + step * 55, 0.08, 'sine', 0.12);
  }

  public playSignalChime() {
    this.vibrate([15, 25, 15]);
    this.tone(660, 0.09, 'sine', 0.1);
    this.tone(880, 0.12, 'sine', 0.09, 0.07);
  }

  public playAccept() {
    this.vibrate(25);
    this.tone(440, 0.1, 'triangle', 0.14);
    this.tone(587, 0.15, 'triangle', 0.14, 0.09);
  }

  public playFold() {
    this.vibrate(30);
    this.tone(360, 0.12, 'sine', 0.12);
    this.tone(240, 0.18, 'sine', 0.11, 0.1);
  }

  public playZapNaCara() {
    this.vibrate([50, 30, 70]);
    this.tone(196, 0.2, 'sawtooth', 0.16);
    this.tone(392, 0.18, 'triangle', 0.16, 0.08);
    this.tone(784, 0.28, 'sine', 0.14, 0.16);
  }

  public playBlefeAprovado() {
    this.vibrate([25, 25, 45]);
    this.tone(523, 0.1, 'triangle', 0.14);
    this.tone(659, 0.1, 'triangle', 0.14, 0.09);
    this.tone(784, 0.2, 'triangle', 0.15, 0.18);
  }

  public playVictory() {
    this.vibrate([40, 40, 60, 40, 100]);
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, 'triangle', 0.16, idx * 0.11);
    });
  }

  public playCoinPurchase() {
    this.vibrate([20, 20, 35]);
    this.tone(880, 0.08, 'sine', 0.13);
    this.tone(1174, 0.15, 'triangle', 0.14, 0.07);
  }

  public playNotificationPop() {
    this.vibrate(25);
    this.tone(660, 0.08, 'sine', 0.11);
    this.tone(990, 0.12, 'sine', 0.1, 0.07);
  }

  public playReactionPop() {
    this.vibrate(15);
    this.tone(587, 0.09, 'triangle', 0.11);
    this.tone(784, 0.1, 'sine', 0.1, 0.06);
  }

  public playTurnNotify() {
    this.vibrate([18, 28, 18]);
    this.tone(523, 0.09, 'sine', 0.11);
    this.tone(659, 0.13, 'triangle', 0.12, 0.08);
  }
}

export const soundEngine = new SoundEngine();
