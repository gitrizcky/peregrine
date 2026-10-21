import { ZodError } from "zod";
import { revalidatePath } from "next/cache";
import { dispatch } from "@/lib/server/mobile/api";
import { ServiceError } from "@/lib/server/mobile/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const { path } = await context.params;
    const result = await dispatch(request, path);
    if (request.method !== "GET") revalidatePath("/", "layout");
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof ZodError)
      return Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.issues
              .map((i) => `${i.path.join(".")}: ${i.message}`)
              .join("; "),
          },
        },
        { status: 400, headers },
      );
    if (error instanceof ServiceError)
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.status,
          headers: {
            ...headers,
            ...(error.status === 429 ? { "Retry-After": "900" } : {}),
          },
        },
      );
    console.error("mobile_api_failure", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Unable to complete the request. Please try again.",
        },
      },
      { status: 500, headers },
    );
  }
}
export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as PUT,
  handle as DELETE,
};
