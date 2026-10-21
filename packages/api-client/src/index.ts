import { z } from "zod";
import { issueSchema, commentSchema } from "@peregrine/types";
import {
  sessionSchema,
  workspaceListSchema,
  metadataSchema,
  taskDetailSchema,
  taskPageSchema,
  commentPageSchema,
  projectPageSchema,
  projectDetailSchema,
  cycleDetailSchema,
  cyclePageSchema,
  preferencesSchema,
  searchSchema,
  type TaskCreate,
  type TaskPatch,
} from "@peregrine/types/mobile";
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function createApiClient(
  baseUrl: string,
  getToken: () => string | undefined,
  onError?: (error: ApiError) => void,
) {
  async function request<T>(
    path: string,
    schema: z.ZodType<T>,
    method = "GET",
    body?: unknown,
    key?: string,
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const token = getToken();
      const response = await fetch(
        `${baseUrl.replace(/\/$/, "")}/api/v1${path}`,
        {
          method,
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(key ? { "Idempotency-Key": key } : {}),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: controller.signal,
        },
      );
      const value = await response.json().catch(() => undefined);
      if (!response.ok) {
        const error = new ApiError(
          response.status,
          value?.error?.code ?? "HTTP_ERROR",
          value?.error?.message ?? "Request failed",
        );
        onError?.(error);
        throw error;
      }
      const parsed = schema.safeParse(value);
      if (!parsed.success)
        throw new ApiError(
          502,
          "INVALID_RESPONSE",
          "The server returned an unexpected response. Please try again.",
        );
      return parsed.data;
    } finally {
      clearTimeout(timeout);
    }
  }
  const query = (params: Record<string, string | undefined>) => {
    const result = new URLSearchParams();
    for (const [key, value] of Object.entries(params))
      if (value !== undefined && value !== "") result.set(key, value);
    return result.toString();
  };
  return {
    login: (email: string, password: string) =>
      request("/auth/login", sessionSchema, "POST", { email, password }),
    logout: () =>
      request("/auth/logout", z.object({ ok: z.boolean() }), "POST"),
    workspaces: () => request("/workspaces", workspaceListSchema),
    metadata: (workspaceId: string) =>
      request(`/workspaces/${workspaceId}`, metadataSchema),
    tasks: (params: Record<string, string | undefined>) =>
      request(`/tasks?${query(params)}`, taskPageSchema),
    task: (id: string) => request(`/tasks/${id}`, taskDetailSchema),
    createTask: (input: TaskCreate, key: string) =>
      request("/tasks", issueSchema, "POST", input, key),
    updateTask: (id: string, patch: TaskPatch) =>
      request(`/tasks/${id}`, issueSchema, "PATCH", patch),
    comments: (id: string, cursor?: string) =>
      request(`/tasks/${id}/comments?${query({ cursor })}`, commentPageSchema),
    comment: (
      id: string,
      body: string,
      mentionUserIds: string[],
      key: string,
    ) =>
      request(
        `/tasks/${id}/comments`,
        commentSchema,
        "POST",
        { body, mentionUserIds },
        key,
      ),
    projects: (workspaceId: string, teamId?: string, cursor?: string) =>
      request(
        `/projects?${query({ workspaceId, teamId, cursor })}`,
        projectPageSchema,
      ),
    project: (id: string) => request(`/projects/${id}`, projectDetailSchema),
    cycles: (workspaceId: string, teamId?: string, cursor?: string) =>
      request(
        `/cycles?${query({ workspaceId, teamId, cursor })}`,
        cyclePageSchema,
      ),
    cycle: (id: string) => request(`/cycles/${id}`, cycleDetailSchema),
    search: (workspaceId: string, q: string) =>
      request(`/search?${query({ workspaceId, q })}`, searchSchema),
    preferences: () => request("/preferences", preferencesSchema),
    setPreferences: (value: z.infer<typeof preferencesSchema>) =>
      request("/preferences", preferencesSchema, "PUT", value),
    registerDevice: (token: string) =>
      request("/devices", z.object({ ok: z.boolean() }), "PUT", { token }),
    unregisterDevice: () =>
      request("/devices", z.object({ ok: z.boolean() }), "DELETE"),
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;
