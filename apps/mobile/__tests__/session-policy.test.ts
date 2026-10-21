import {
  validSession,
  canReadCache,
  cacheKey,
  CACHE_MAX_AGE,
} from "../src/session-policy";
it("rejects expired and malformed sessions", () => {
  expect(validSession("invalid", 100)).toBe(false);
  expect(validSession(new Date(100).toISOString(), 100)).toBe(false);
  expect(validSession(new Date(101).toISOString(), 100)).toBe(true);
});
it("expires cached data at 24 hours", () => {
  expect(canReadCache(1000, 1000 + CACHE_MAX_AGE - 1)).toBe(true);
  expect(canReadCache(1000, 1000 + CACHE_MAX_AGE)).toBe(false);
});
it("isolates cache by backend and account", () => {
  expect(cacheKey("a", "1")).not.toEqual(cacheKey("a", "2"));
  expect(cacheKey("a", "1")).not.toEqual(cacheKey("b", "1"));
});
