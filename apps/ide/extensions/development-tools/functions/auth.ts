import { electron } from "@better-auth/electron";
import { functionBaseUrl } from "@neon/env";
import { attachDatabasePool } from "@neon/functions";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { PostgresDialect } from "kysely";
import nodemailer from "nodemailer";
import { Pool } from "pg";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for Orbit authentication.`);
  return value;
}

const databaseUrl = requiredEnv("DATABASE_URL");
const smtpUrl = requiredEnv("SMTP_URL");
const smtpFrom = requiredEnv("SMTP_FROM");
const mailer = nodemailer.createTransport(smtpUrl);
const pool = new Pool({ connectionString: databaseUrl, max: 5 });
const database = {
  dialect: new PostgresDialect({ pool }),
  type: "postgres" as const,
  schemaName: "orbit_auth"
};
attachDatabasePool(pool);

const auth = betterAuth({
  baseURL: `${functionBaseUrl("orbitauth")}/api/auth`,
  secret: requiredEnv("BETTER_AUTH_SECRET"),
  database,
  trustedOrigins: ["com.mjselorm.orbit:/"],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true
  },
  emailVerification: {
    sendOnSignUp: true
  },
  plugins: [
    electron(),
    emailOTP({
      overrideDefaultEmailVerification: true,
      storeOTP: "hashed",
      sendVerificationOTP: async ({ email, otp, type }) => {
        const purpose = type === "email-verification"
          ? "verify your Orbit account"
          : type === "forget-password"
            ? "reset your Orbit password"
            : type === "sign-in"
              ? "sign in to Orbit"
              : "confirm your Orbit email change";
        await mailer.sendMail({
          from: smtpFrom,
          to: email,
          subject: "Your Orbit verification code",
          text: `Use ${otp} to ${purpose}. This code expires in 5 minutes. If you did not request it, you can ignore this email.`
        });
      }
    })
  ]
});

export default {
  fetch(request: Request): Response | Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/sign-in") {
      return new Response("Sign in with email from the Orbit desktop app.", {
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
    return auth.handler(request);
  }
};
