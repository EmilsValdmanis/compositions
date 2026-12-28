// Queue work on the same user or room while independent games keep moving.
// A rejected command must not poison the queue for the next command.
export class Serial {
  private tails = new Map<string, Promise<void>>();
  run<T>(key: string, fn: () => Promise<T>) {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const result = previous.then(fn);
    const cleanup = () => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    };
    const tail = result.then(cleanup, cleanup);
    this.tails.set(key, tail);
    return result;
  }
}
