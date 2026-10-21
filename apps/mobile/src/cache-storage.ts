/** Serialize persistence writes so logout cannot race a delayed cache snapshot. */
export function accountStorage(storage: {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
  removeItem: (key: string) => Promise<unknown>;
}) {
  let blocked = false;
  let pending: Promise<unknown> = Promise.resolve();
  function enqueue(operation: () => Promise<unknown>) {
    pending = pending.catch(() => undefined).then(operation);
    return pending.then(() => undefined);
  }
  return {
    disable: () => {
      blocked = true;
    },
    getItem: async (key: string) => {
      await pending;
      return storage.getItem(key);
    },
    setItem: (key: string, value: string) =>
      enqueue(async () => {
        if (!blocked) await storage.setItem(key, value);
      }),
    removeItem: (key: string) => enqueue(() => storage.removeItem(key)),
  };
}
