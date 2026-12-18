import { auth, configured, emailEnabled } from "@/server/auth";
async function handle(request: Request) {
  if (!configured)
    return Response.json(
      { message: "Accounts are unavailable" },
      { status: 503 },
    );
  if (
    !emailEnabled &&
    new URL(request.url).pathname.endsWith("/sign-up/email") &&
    !["localhost", "127.0.0.1"].includes(
      new URL(process.env.BETTER_AUTH_URL!).hostname,
    )
  )
    return Response.json(
      { message: "Email verification must be configured before registration" },
      { status: 503 },
    );
  return auth().handler(request);
}
export { handle as GET, handle as POST };
