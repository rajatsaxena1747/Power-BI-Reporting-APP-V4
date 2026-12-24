import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { isClientAbortError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (isClientAbortError(error)) {
      return new Response(null, { status: 499 });
    }
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    if (
      error instanceof Error &&
      (error.message.startsWith("Server function info not found for ") ||
        error.message.startsWith("Invalid server function ID: ") ||
        error.stack?.includes("getServerFnById"))
    ) {
      return Response.json({ error: "Server function not found." }, { status: 404 });
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  origin: (origin, ctx) => {
    try {
      const originUrl = new URL(origin);
      const reqUrl = new URL(ctx.request.url);
      if (originUrl.origin === reqUrl.origin) return true;
      const forwardedHost = ctx.request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
      const host = forwardedHost || ctx.request.headers.get("host")?.split(",")[0]?.trim();
      const forwardedProto = ctx.request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
      if (!host) return false;
      const expectedProto = forwardedProto
        ? `${forwardedProto.replace(/:$/, "")}:`
        : reqUrl.protocol;
      return (
        originUrl.host.toLowerCase() === host.toLowerCase() && originUrl.protocol === expectedProto
      );
    } catch {
      return false;
    }
  },
});

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
// Enabling Lovable Cloud adds functionMiddleware: [attachSupabaseAuth], the bearer token that
// requireSupabaseAuth server functions need. Add it by hand only if Lovable Cloud or a
// user-managed Supabase project is connected, no middleware here sets Authorization, and the
// project did not intentionally replace it.
export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
