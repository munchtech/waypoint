// Saves the newest value once edits pause: a burst of keystrokes becomes one write, a value that is
// replaced before it is written is never written, and one write runs at a time, so a slow save cannot
// overtake a later one. A value waits at most `longest` ms behind a stream of edits. `flush` writes the
// waiting value at once and resolves when nothing is waiting or being written.
export class SaveQueue<T> {
  private next?: { value: T };
  private timer?: ReturnType<typeof setTimeout>;
  private since = 0;
  private writing = false;
  private due = false;
  private failed = false;
  private idle: (() => void)[] = [];
  constructor(
    private write: (value: T) => Promise<unknown>,
    private settled: (value: T, failed: boolean, latest: boolean, error?: unknown) => void,
    private wait = 400,
    private longest = 2000,
  ) {}
  push(value: T) {
    const now = Date.now();
    if (!this.next) this.since = now;
    this.next = { value };
    clearTimeout(this.timer);
    const delay = Math.min(this.wait, this.since + this.longest - now);
    if (delay > 0) this.timer = setTimeout(() => this.start(), delay);
    else this.start();
  }
  flush() {
    this.start();
    return new Promise<void>((resolve) => {
      if (!this.waiting) resolve();
      else this.idle.push(resolve);
    });
  }
  // Something is waiting to be written, being written, or the last write failed.
  get unsaved() {
    return this.waiting || this.failed;
  }
  get waiting() {
    return !!this.next || this.writing;
  }
  private start() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.due = true;
    void this.pump();
  }
  private async pump() {
    if (this.writing) return;
    this.writing = true;
    while (this.next && this.due) {
      const { value } = this.next;
      this.next = undefined;
      this.due = false;
      let error: unknown;
      try {
        await this.write(value);
        this.failed = false;
      } catch (e) {
        this.failed = true;
        error = e;
      }
      this.settled(value, this.failed, !this.next, error);
    }
    this.writing = false;
    if (!this.waiting) for (const resolve of this.idle.splice(0)) resolve();
  }
}
