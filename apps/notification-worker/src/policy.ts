export function retryDelay(attempt: number) {
  return Math.min(3600, 15 * 2 ** Math.min(attempt, 8));
}
export function permanentPushError(code: string | undefined) {
  return code === "DeviceNotRegistered" || code === "MessageTooBig";
}
export function notificationBody(kind: string) {
  return kind === "mention"
    ? "You were mentioned in a task comment."
    : "A task was assigned to you.";
}
