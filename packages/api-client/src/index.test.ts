import { afterEach, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "./index";
afterEach(() => vi.unstubAllGlobals());
it("preserves authentication failure handling when a proxy returns non-JSON", async () => {
  const onError = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("Unauthorized", { status: 401 })),
  );
  const api = createApiClient(
    "https://peregrine.example",
    () => "credential",
    onError,
  );
  await expect(api.workspaces()).rejects.toMatchObject({ status: 401 });
  expect(onError).toHaveBeenCalledWith(
    expect.objectContaining({ status: 401 }),
  );
});
it("rejects incompatible successful responses without exposing validation internals", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ unexpected: true })),
  );
  const api = createApiClient("https://peregrine.example", () => "credential");
  await expect(api.workspaces()).rejects.toEqual(
    new ApiError(
      502,
      "INVALID_RESPONSE",
      "The server returned an unexpected response. Please try again.",
    ),
  );
});
it("sends explicit retry keys and bearer credentials without automatic retries", async () => {
  const fetch = vi.fn().mockRejectedValue(new Error("Connection lost"));
  vi.stubGlobal("fetch", fetch);
  const api = createApiClient("https://peregrine.example/", () => "credential");
  await expect(
    api.comment("task", "Hello", [], "retry-key-123456789"),
  ).rejects.toThrow("Connection lost");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].headers).toMatchObject({
    Authorization: "Bearer credential",
    "Idempotency-Key": "retry-key-123456789",
  });
});
it("supports React Native's AbortController without AbortSignal.timeout", async () => {
  vi.stubGlobal("AbortSignal", {});
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([])));
  const api = createApiClient("https://peregrine.example", () => undefined);
  await expect(api.workspaces()).resolves.toEqual([]);
});
