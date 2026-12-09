/**
 * Studio-grade WebAudio sound engine powered by synthesized SFX/BGM assets
 * and BreezeTTS2 Chinese voice lines (`public/audio/*.wav`), with seamless looping
 * continuous fart jet audio and automatic graceful fallback in headless environments.
 */
type SoundKey =
  | 'bgm_waterpark'
  | 'sfx_fart_1'
  | 'sfx_fart_2'
  | 'sfx_fart_loop'
  | 'sfx_explosion'
  | 'sfx_poop'
  | 'sfx_penguin_squawk'
  | 'sfx_checkpoint'
  | 'sfx_ice_crack'
  | 'sfx_ice_shatter'
  | 'sfx_splash'
  | 'sfx_freeze'
  | 'sfx_bounce'
  | 'sfx_countdown'
  | 'sfx_go'
  | 'sfx_victory'
  | 'sfx_ui_pop'
  | 'vo_go'
  | 'vo_checkpoint'
  | 'vo_frozen'
  | 'vo_exploded'
  | 'vo_shattered'
  | 'vo_poop'
  | 'vo_victory';

const AUDIO_MANIFEST: Record<SoundKey, string> = {
  bgm_waterpark: './audio/bgm_waterpark.wav',
  sfx_fart_1: './audio/sfx_fart_1.wav',
  sfx_fart_2: './audio/sfx_fart_2.wav',
  sfx_fart_loop: './audio/sfx_fart_loop.wav',
  sfx_explosion: './audio/sfx_explosion.wav',
  sfx_poop: './audio/sfx_poop.wav',
  sfx_penguin_squawk: './audio/sfx_penguin_squawk.wav',
  sfx_checkpoint: './audio/sfx_checkpoint.wav',
  sfx_ice_crack: './audio/sfx_ice_crack.wav',
  sfx_ice_shatter: './audio/sfx_ice_shatter.wav',
  sfx_splash: './audio/sfx_splash.wav',
  sfx_freeze: './audio/sfx_freeze.wav',
  sfx_bounce: './audio/sfx_bounce.wav',
  sfx_countdown: './audio/sfx_countdown.wav',
  sfx_go: './audio/sfx_go.wav',
  sfx_victory: './audio/sfx_victory.wav',
  sfx_ui_pop: './audio/sfx_ui_pop.wav',
  vo_go: './audio/vo_go.wav',
  vo_checkpoint: './audio/vo_checkpoint.wav',
  vo_frozen: './audio/vo_frozen.wav',
  vo_exploded: './audio/vo_exploded.wav',
  vo_shattered: './audio/vo_shattered.wav',
  vo_poop: './audio/vo_poop.wav',
  vo_victory: './audio/vo_victory.wav',
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;

  private buffers = new Map<SoundKey, AudioBuffer>();
  private loadingStarted = false;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmWanted = false;
  private activeVoice: AudioBufferSourceNode | null = null;
  private lastVoiceMs = 0;

  private fartLoopSource: AudioBufferSourceNode | null = null;
  private fartLoopGain: GainNode | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.88;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.24;
      this.bgmGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.88;
      this.sfxGain.connect(this.masterGain);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 0.94;
      this.voiceGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAll();
    }
    return this.ctx;
  }

  private async preloadAll(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;

    const decodeKey = async (key: SoundKey) => {
      if (this.buffers.has(key)) return;
      try {
        const res = await fetch(AUDIO_MANIFEST[key]);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(key, decoded);
        if (key === 'bgm_waterpark' && this.bgmWanted && !this.bgmSource && !this.muted) {
          this.startBgmBuffer(decoded);
        }
      } catch {
        // Ignore decode errors on restricted/headless hosts
      }
    };

    const priorityKeys: SoundKey[] = [
      'sfx_ui_pop',
      'bgm_waterpark',
      'sfx_fart_1',
      'sfx_fart_2',
      'sfx_fart_loop',
      'sfx_poop',
      'sfx_penguin_squawk',
      'sfx_checkpoint',
      'sfx_explosion',
      'sfx_countdown',
      'sfx_go',
      'vo_go',
    ];
    await Promise.allSettled(priorityKeys.map((k) => decodeKey(k)));

    const deferredKeys = (Object.keys(AUDIO_MANIFEST) as SoundKey[]).filter((k) => !priorityKeys.includes(k));
    void Promise.allSettled(deferredKeys.map((k) => decodeKey(k)));
  }

  private startBgmBuffer(buf: AudioBuffer): void {
    if (!this.ctx || !this.bgmGain || this.bgmSource) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.bgmGain);
    src.start(0);
    this.bgmSource = src;
  }

  unlockAndStartBgm(): void {
    this.bgmWanted = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bgmBuf = this.buffers.get('bgm_waterpark');
    if (bgmBuf && !this.bgmSource) {
      this.startBgmBuffer(bgmBuf);
    }
  }

  setBgmDucked(ducked: boolean): void {
    if (!this.bgmGain || !this.ctx) return;
    this.bgmGain.gain.setTargetAtTime(ducked ? 0.08 : 0.24, this.ctx.currentTime, 0.16);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.88, this.ctx.currentTime, 0.04);
    }
    if (muted) {
      this.stopContinuousFartSound();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playBuffer(
    key: SoundKey,
    options?: { volume?: number; rate?: number; isVoice?: boolean; forceVoice?: boolean }
  ): boolean {
    const ctx = this.ensureContext();
    const buf = this.buffers.get(key);
    if (!ctx || !buf || !this.sfxGain || !this.voiceGain) return false;

    if (options?.isVoice) {
      const nowMs = performance.now();
      if (!options.forceVoice && nowMs - this.lastVoiceMs < 1800) return false;
      this.lastVoiceMs = nowMs;
      if (this.activeVoice) {
        try {
          this.activeVoice.stop();
        } catch {
          // ignore
        }
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = options?.rate ?? 1.0;

    const gain = ctx.createGain();
    gain.gain.value = options?.volume ?? 1.0;

    src.connect(gain).connect(options?.isVoice ? this.voiceGain : this.sfxGain);
    src.start(0);

    if (options?.isVoice) {
      this.activeVoice = src;
      src.onended = () => {
        if (this.activeVoice === src) this.activeVoice = null;
      };
    }
    return true;
  }

  /**
   * Seamless looping bubbling continuous fart jet while holding the fart key/button.
   * Pitch gently rises as remaining gasEnergy gets low!
   */
  updateContinuousFartSound(active: boolean, gasEnergy: number): void {
    if (!active || this.muted) {
      this.stopContinuousFartSound();
      return;
    }
    const ctx = this.ensureContext();
    const buf = this.buffers.get('sfx_fart_loop');
    if (!ctx || !buf || !this.sfxGain) return;

    if (!this.fartLoopSource || !this.fartLoopGain) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0.02;
      src.connect(gain).connect(this.sfxGain);
      src.start(0);
      this.fartLoopSource = src;
      this.fartLoopGain = gain;
    }

    const exertion = 1 - Math.max(0, Math.min(1, gasEnergy));
    const rate = 0.92 + exertion * 0.36;
    const vol = 0.44 + exertion * 0.24;
    this.fartLoopSource.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.06);
    this.fartLoopGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.05);
  }

  stopContinuousFartSound(): void {
    if (this.fartLoopSource) {
      try {
        this.fartLoopSource.stop();
        this.fartLoopSource.disconnect();
      } catch {
        // ignore
      }
      this.fartLoopSource = null;
    }
    if (this.fartLoopGain) {
      try {
        this.fartLoopGain.disconnect();
      } catch {
        // ignore
      }
      this.fartLoopGain = null;
    }
  }

  playUiPop(): void {
    this.playBuffer('sfx_ui_pop', { volume: 0.72, rate: 0.96 + Math.random() * 0.12 });
  }

  playTapFart(): void {
    const key: SoundKey = Math.random() < 0.5 ? 'sfx_fart_1' : 'sfx_fart_2';
    this.playBuffer(key, { volume: 0.78, rate: 0.9 + Math.random() * 0.24 });
  }

  playFartExhausted(): void {
    this.stopContinuousFartSound();
    this.playBuffer('sfx_fart_2', { volume: 0.84, rate: 1.32 });
  }

  playPoopSpawn(): void {
    this.playBuffer('sfx_poop', { volume: 0.95, rate: 0.94 + Math.random() * 0.14 });
    this.playBuffer('vo_poop', { volume: 0.92, isVoice: true });
  }

  playPenguinSquawk(rate = 1.0): void {
    this.playBuffer('sfx_penguin_squawk', { volume: 0.95, rate: rate + (Math.random() - 0.5) * 0.12 });
  }

  playCheckpointReached(): void {
    this.playBuffer('sfx_checkpoint', { volume: 0.92 });
    this.playBuffer('vo_checkpoint', { volume: 0.92, isVoice: true });
  }

  playMineExplosion(): void {
    this.stopContinuousFartSound();
    this.playBuffer('sfx_explosion', { volume: 1.0 });
    this.playBuffer('vo_exploded', { volume: 0.95, isVoice: true, forceVoice: true });
  }

  playShatteredOnIce(): void {
    this.stopContinuousFartSound();
    this.playBuffer('sfx_ice_shatter', { volume: 1.0, rate: 0.92 });
    this.playBuffer('vo_shattered', { volume: 0.94, isVoice: true, forceVoice: true });
  }

  playIceCrack(): void {
    this.playBuffer('sfx_ice_crack', { volume: 0.82, rate: 0.94 + Math.random() * 0.12 });
  }

  playWalrusBounce(comboCount = 1): void {
    const pitchBoost = Math.min(0.45, Math.max(0, comboCount - 1) * 0.1);
    this.playBuffer('sfx_bounce', { volume: 0.92, rate: 0.92 + pitchBoost + Math.random() * 0.08 });
  }

  playSplash(): void {
    this.playBuffer('sfx_splash', { volume: 0.88, rate: 0.94 + Math.random() * 0.12 });
  }

  playFreezeCube(): void {
    this.stopContinuousFartSound();
    this.playBuffer('sfx_freeze', { volume: 0.95 });
    this.playBuffer('vo_frozen', { volume: 0.94, isVoice: true, forceVoice: true });
  }

  playCountdownBeep(go = false): void {
    if (go) {
      this.playBuffer('sfx_go', { volume: 0.85 });
      this.playBuffer('vo_go', { volume: 0.92, isVoice: true, forceVoice: true });
    } else {
      this.playBuffer('sfx_countdown', { volume: 0.78 });
    }
  }

  playVictoryFanfare(): void {
    this.stopContinuousFartSound();
    this.setBgmDucked(true);
    this.playBuffer('sfx_victory', { volume: 0.95 });
    this.playBuffer('vo_victory', { volume: 0.95, isVoice: true, forceVoice: true });
  }

  dispose(): void {
    this.stopContinuousFartSound();
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch {
        // ignore
      }
      this.bgmSource = null;
    }
    if (this.activeVoice) {
      try {
        this.activeVoice.stop();
      } catch {
        // ignore
      }
      this.activeVoice = null;
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
