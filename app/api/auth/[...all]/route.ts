import { auth, configured, registrationOpen } from "@/server/auth";
async function handle(request: Request) {
  if (!configured)
    return Response.json(
      { message: "Accounts are unavailable" },
      { status: 503 },
    );
  if (
    !registrationOpen &&
    new URL(request.url).pathname.replace(/\/+$/, "").endsWith("/sign-up/email")
  )
    return Response.json(
      { message: "Email verification must be configured before registration" },
      { status: 503 },
    );
  return auth().handler(request);
}
export { handle as GET, handle as POST };
