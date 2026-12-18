import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import * as webpush from "web-push";
const keys = webpush.generateVAPIDKeys();
const values = [
  "BETTER_AUTH_SECRET=" + randomBytes(48).toString("hex"),
  "VAPID_PUBLIC_KEY=" + keys.publicKey,
  "VAPID_PRIVATE_KEY=" + keys.privateKey,
];
if (process.argv.includes("--local"))
  values.push(
    "BETTER_AUTH_URL=http://localhost:3217",
    "VAPID_SUBJECT=mailto:dev@example.com",
    "DATABASE_URL=postgresql://mymuslim:" +
      randomBytes(24).toString("hex") +
      "@127.0.0.1:55437/mymuslim",
  );
const file = process.argv.includes("--local")
  ? ".env.local"
  : ".env.production-keys";
writeFileSync(file, values.join("\n") + "\n", { flag: "wx", mode: 0o600 });
console.log("Generated " + file + " locally. Never commit this file.");
