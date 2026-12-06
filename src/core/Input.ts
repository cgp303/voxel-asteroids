// Copied from voxel-games/src/core/Input.ts on 2026-11-26; modified: removed analog/mobile controls and tap handling.

/**
 * Keyboard state. Screens poll isDown / wasPressed; call endFrame() after the frame's updates.
 */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  private listening = false;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const key = e.key;
    if (!this.down.has(key)) {
      this.down.add(key);
      this.pressed.add(key);
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const key = e.key;
    this.down.delete(key);
    this.released.add(key);
  };

  private readonly onBlur = (): void => {
    this.down.clear();
  };

  public start(): void {
    if (this.listening) return;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.listening = true;
  }

  public stop(): void {
    if (!this.listening) return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.listening = false;
    this.down.clear();
    this.pressed.clear();
    this.released.clear();
  }

  /** Clear edge-triggered state at end of frame (after updates) */
  public endFrame(): void {
    this.pressed.clear();
    this.released.clear();
  }

  public isDown(key: string): boolean {
    return this.down.has(key);
  }

  public wasPressed(key: string): boolean {
    return this.pressed.has(key);
  }

  public wasReleased(key: string): boolean {
    return this.released.has(key);
  }

  public wasAnyPressed(keys: readonly string[]): boolean {
    for (let i = 0; i < keys.length; i++) {
      if (this.pressed.has(keys[i])) return true;
    }
    return false;
  }

  public isAnyDown(keys: readonly string[]): boolean {
    for (let i = 0; i < keys.length; i++) {
      if (this.down.has(keys[i])) return true;
    }
    return false;
  }
}
