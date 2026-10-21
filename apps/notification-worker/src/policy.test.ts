import { describe, it, expect } from "vitest";
import { notificationBody, permanentPushError, retryDelay } from "./policy";
describe("notification delivery policy", () => {
  it("backs off with an upper bound", () => {
    expect(retryDelay(1)).toBe(30);
    expect(retryDelay(30)).toBe(3600);
  });
  it("disables retries only for permanent device/message errors", () => {
    expect(permanentPushError("DeviceNotRegistered")).toBe(true);
    expect(permanentPushError("MessageRateExceeded")).toBe(false);
  });
  it("uses generic previews", () => {
    expect(notificationBody("mention")).toBe(
      "You were mentioned in a task comment.",
    );
  });
});
