import { accountStorage } from "../src/cache-storage";
it("prevents late snapshots from restoring cache after logout", async () => {
  const values = new Map<string, string>();
  const storage = accountStorage({
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  });
  await storage.setItem("account", "private work");
  storage.disable();
  await Promise.all([
    storage.removeItem("account"),
    storage.setItem("account", "late snapshot"),
  ]);
  expect(await storage.getItem("account")).toBeNull();
});
it("waits for an already-running write before removing an account", async () => {
  let finish!: () => void;
  const events: string[] = [];
  const storage = accountStorage({
    getItem: async () => null,
    setItem: async () => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      events.push("write");
    },
    removeItem: async () => {
      events.push("remove");
    },
  });
  const write = storage.setItem("account", "work");
  await Promise.resolve();
  await Promise.resolve();
  storage.disable();
  const remove = storage.removeItem("account");
  finish();
  await Promise.all([write, remove]);
  expect(events).toEqual(["write", "remove"]);
});
