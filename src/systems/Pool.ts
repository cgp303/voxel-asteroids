/**
 * Fixed-capacity object pool. All objects are created up front; acquire and release never allocate.
 * Live objects occupy items[0..count), so they can be iterated as a dense array.
 * Pools manage game objects only, not render instance slots.
 */
export class Pool<T> {
  public readonly items: T[] = [];
  public count = 0;

  constructor(capacity: number, factory: (index: number) => T) {
    for (let i = 0; i < capacity; i++) this.items.push(factory(i));
  }

  public get capacity(): number {
    return this.items.length;
  }

  /** Returns a free object, or null when the pool is exhausted. */
  public acquire(): T | null {
    return this.count < this.items.length ? this.items[this.count++] : null;
  }

  /**
   * Releases the live object at index by swapping the last live object into its place. Iterate backwards when
   * releasing inside a loop.
   */
  public releaseAt(index: number): void {
    const last = --this.count;
    const item = this.items[index];
    this.items[index] = this.items[last];
    this.items[last] = item;
  }

  public release(item: T): void {
    const i = this.items.indexOf(item);
    if (i >= 0 && i < this.count) this.releaseAt(i);
  }

  public clear(): void {
    this.count = 0;
  }
}
