import { auth, configured, db } from "./auth";
import { z } from "zod";
export function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function error(message: string, status = 400) {
  return json({ error: message }, status);
}
export async function session(request: Request) {
  return configured
    ? (await auth().api.getSession({ headers: request.headers }))?.user
    : null;
}
export function roles(id?: string) {
  const includes = (list?: string) =>
    !!id &&
    !!list
      ?.split(",")
      .map((x) => x.trim())
      .includes(id);
  return {
    editor: includes(process.env.EDITOR_IDS),
    reviewer: includes(process.env.REVIEWER_IDS),
  };
}
export function protect(
  handler: (r: Request, id: string) => Promise<Response>,
) {
  return async (r: Request) => {
    try {
      if (
        r.method !== "GET" &&
        (r.headers.get("origin") !==
          new URL(process.env.BETTER_AUTH_URL!).origin ||
          r.headers.get("content-type")?.split(";")[0] !== "application/json")
      )
        return error("Origin rejected", 403);
      if (Number(r.headers.get("content-length")) > 524288)
        return error("Request too large", 413);
      const user = await session(r);
      if (!user || r.headers.get("x-profile") !== user.id)
        return error("Sign in again", 401);
      return await handler(r, user.id);
    } catch (e) {
      if (e instanceof SyntaxError || e instanceof z.ZodError)
        return error("Invalid input");
      return error("Service unavailable. Please retry.", 503);
    }
  };
}
export async function transaction(
  fn: (client: import("pg").PoolClient) => Promise<Response>,
) {
  const c = await db.connect();
  try {
    await c.query("begin");
    const response = await fn(c);
    await c.query(response.ok ? "commit" : "rollback");
    return response;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
