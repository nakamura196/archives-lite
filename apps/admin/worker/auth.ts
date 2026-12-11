import { createRemoteJWKSet, jwtVerify } from "jose";
import type { MiddlewareHandler } from "hono";
import type { Env } from "./env.ts";

// Cloudflare Access puts a signed JWT in this header on every request it lets through.
// Checking it in the Worker means a misconfigured Access policy (or a request that reaches
// the workers.dev hostname directly) still cannot read or change the catalogue.
const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export const requireAccess: MiddlewareHandler<{ Bindings: Env; Variables: { user: string } }> = async (c, next) => {
  // The dev bypass also requires a localhost hostname. @cloudflare/vite-plugin copies .dev.vars
  // into the build output, so the variable alone is not a safe switch.
  const host = new URL(c.req.url).hostname;
  if (c.env.ALLOW_UNAUTHENTICATED === "true" && (host === "localhost" || host === "127.0.0.1")) {
    c.set("user", "local-dev");
    return next();
  }
  const team = c.env.ACCESS_TEAM_DOMAIN;
  const aud = c.env.ACCESS_AUD;
  if (!team || !aud) return c.json({ error: "access_not_configured" }, 503);
  const token = c.req.header("Cf-Access-Jwt-Assertion");
  if (!token) return c.json({ error: "unauthenticated" }, 401);
  let jwks = jwksCache.get(team);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${team}/cdn-cgi/access/certs`));
    jwksCache.set(team, jwks);
  }
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: `https://${team}`, audience: aud });
    c.set("user", String(payload.email ?? payload.sub ?? "unknown"));
  } catch {
    return c.json({ error: "invalid_token" }, 401);
  }
  return next();
};
