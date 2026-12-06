import type { NextRequest } from "next/server";

/** Appel légitime de Vercel Cron : avec CRON_SECRET si défini, sinon l'agent « vercel-cron ». */
export function isCronRequest(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) return request.headers.get("authorization") === `Bearer ${secret}`;
  return (request.headers.get("user-agent") ?? "").startsWith("vercel-cron");
}
