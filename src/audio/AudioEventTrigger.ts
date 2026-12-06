import type { EventBus } from '../core/EventBus.ts';
import { AUDIO, GameEvents, type GameEventName } from '../config/events.ts';
import type { AudioManager } from './AudioManager.ts';

const THRUST_FADE_MS = 500;

/** Plays sounds in response to bus events, so game code only emits events and never touches audio. */
export class AudioEventTrigger {
  private readonly bus: EventBus;
  private readonly audio: AudioManager;
  private unsubscribers: Array<() => void> = [];

  constructor(bus: EventBus, audio: AudioManager) {
    this.bus = bus;
    this.audio = audio;
  }

  public attach(): void {
    this.detach();
    for (const key of Object.keys(AUDIO) as GameEventName[]) {
      const sound = AUDIO[key]!;
      this.unsubscribers.push(this.bus.on(GameEvents[key], (payload) => this.handle(key, sound, payload)));
    }
  }

  public detach(): void {
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
  }

  /** Default is to play the mapped sound; loops are started, faded or stopped here instead. */
  private handle(key: GameEventName, sound: string, _payload: unknown): void {
    switch (key) {
      case 'thrustStart':
      case 'ufoSpawned':
        this.audio.playLoop(sound);
        break;
      case 'thrustStop':
        this.audio.fade(sound, THRUST_FADE_MS);
        break;
      case 'ufoGone':
        this.audio.stop(sound);
        break;
      default:
        this.audio.play(sound);
        break;
    }
  }
}
