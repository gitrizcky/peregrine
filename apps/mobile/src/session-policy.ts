export const CACHE_MAX_AGE = 24 * 60 * 60 * 1000;
export function validSession(expiresAt: string, now = Date.now()) {
  return Number.isFinite(Date.parse(expiresAt)) && Date.parse(expiresAt) > now;
}
export function cacheKey(origin: string, userId: string) {
  return `peregrine:v1:${origin}:${userId}`;
}
export function canReadCache(updatedAt: number, now = Date.now()) {
  return updatedAt > 0 && now - updatedAt < CACHE_MAX_AGE;
}
