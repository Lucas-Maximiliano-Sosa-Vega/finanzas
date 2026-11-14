import "server-only";

import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export interface ApiAccess {
  secret: string;
  userId: string;
}

/** Configuración compartida por los endpoints sin sesión (/api/mcp, /api/sms). */
export function getApiAccess(): ApiAccess | null {
  const secret = process.env.MCP_SECRET;
  const userId = process.env.MCP_USER_ID;
  return secret && secret.length >= 24 && userId ? { secret, userId } : null;
}

function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** `Authorization: Bearer <clave>` o `?key=<clave>`. */
export function isAuthorized(request: NextRequest, secret: string) {
  const header = request.headers.get("authorization");
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const provided = bearer ?? request.nextUrl.searchParams.get("key");
  return provided !== null && safeEqual(provided, secret);
}
