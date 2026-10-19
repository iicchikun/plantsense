import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

// Trust a forwarding header only when our own proxy sets it; otherwise use the socket
export function clientIp(c: Context, trustedHeader: string | undefined): string {
  const forwarded = trustedHeader ? c.req.header(trustedHeader) : undefined;
  if (forwarded) return forwarded.split(",")[0]!.trim();
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    // app.request in tests has no socket
    return "unknown";
  }
}
