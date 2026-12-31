/**
 * One pair of hands: record handling, tip changes and brushing are long animations that must
 * never overlap. A request made while one is running waits; only the latest waiting request is
 * kept, because the earlier ones are stale by then.
 */
export interface Hands {
  /** True while a task is running or waiting. */
  readonly busy: boolean;
  /** Runs `task` when the hands are free. */
  run(task: () => Promise<void>): void;
}

export function createHands(
  onChange: (busy: boolean) => void = () => {},
  onError: (error: unknown) => void = (error) => console.error(error),
): Hands {
  let running = false;
  let waiting: (() => Promise<void>) | null = null;

  async function work(first: () => Promise<void>): Promise<void> {
    running = true;
    onChange(true);
    let task: (() => Promise<void>) | null = first;
    while (task) {
      try {
        await task();
      } catch (error) {
        onError(error);
      }
      task = waiting;
      waiting = null;
    }
    running = false;
    onChange(false);
  }

  return {
    get busy() {
      return running;
    },
    run(task) {
      if (running) waiting = task;
      else void work(task);
    },
  };
}
