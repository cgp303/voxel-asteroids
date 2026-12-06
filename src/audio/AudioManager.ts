// Adapted from voxel-games/src/audio/AudioManager.ts (playThen / fadeThenPlay dropped).
import { Howl } from 'howler';
import { AUDIO_PATHS } from '../assets/manifests.ts';
import type { TrackLoad } from '../assets/Preloader.ts';

export class AudioManager {
  private readonly sounds = new Map<string, Howl>();
  private readonly baseVolume = new Map<string, number>();

  /**
   * Creates every sound and waits for those marked `preload`, counting each with `track`. Sounds not marked `preload`
   * are created unloaded; call loadBackground() to fetch them. A sound that fails to load is logged and counted as
   * done, so the preload never stalls.
   */
  public async preload(track: TrackLoad = (load) => load): Promise<void> {
    const loads: Promise<void>[] = [];
    for (const [id, asset] of Object.entries(AUDIO_PATHS)) {
      this.baseVolume.set(id, asset.volume);
      let settle: () => void = () => {};
      const loaded = new Promise<void>((resolve) => (settle = resolve));
      const sound = new Howl({
        src: [asset.src],
        volume: asset.volume,
        loop: asset.loop,
        preload: asset.preload,
        onload: () => settle(),
        onloaderror: (_soundId, err) => {
          console.error(`[AudioManager] could not load "${id}" (${asset.src}):`, err);
          settle();
        },
      });
      this.sounds.set(id, sound);
      if (asset.preload) loads.push(track(loaded));
    }
    await Promise.all(loads);
  }

  /** Starts loading every sound not marked `preload`. One played before it has loaded starts once it has. */
  public loadBackground(): void {
    for (const [id, asset] of Object.entries(AUDIO_PATHS)) {
      if (asset.preload) continue;
      const sound = this.sounds.get(id);
      if (sound && sound.state() === 'unloaded') sound.load();
    }
  }

  public play(id: string): void {
    const sound = this.sounds.get(id);
    if (!sound) return;
    // Cancel any fade-out still pending from an earlier run, and restore full volume.
    sound.off('fade');
    // play() always starts a new instance; stop a loop first so a restart never overlaps one still fading.
    if (sound.loop()) sound.stop();
    sound.volume(this.baseVolume.get(id) ?? 1);
    sound.play();
  }

  /** Starts a loop if it is not already playing. A fade in progress is cancelled and the volume restored, without a restart. */
  public playLoop(id: string): void {
    const sound = this.sounds.get(id);
    if (!sound) return;
    sound.off('fade');
    sound.volume(this.baseVolume.get(id) ?? 1);
    if (!sound.playing()) sound.play();
  }

  /** Ramps the sound to silence, then stops it and restores its volume for the next play. */
  public fade(id: string, durationMs = 1000): void {
    const sound = this.sounds.get(id);
    if (!sound) return;
    const from = sound.volume();
    const restore = this.baseVolume.get(id) ?? from;
    sound.once('fade', () => {
      sound.stop();
      sound.volume(restore);
    });
    sound.fade(from, 0, durationMs);
  }

  /** Stops the sound immediately. */
  public stop(id: string): void {
    const sound = this.sounds.get(id);
    if (!sound) return;
    sound.off('fade');
    sound.stop();
    sound.volume(this.baseVolume.get(id) ?? 1);
  }
}
