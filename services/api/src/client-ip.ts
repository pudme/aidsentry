import { isIP } from "node:net";

/**
 * `CloudFront-Viewer-Address` is `<ip>:<port>`; IPv6 addresses are not bracketed,
 * so the port is always the segment after the last colon.
 */
export function ipFromViewerAddress(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const lastColon = trimmed.lastIndexOf(":");
  if (lastColon <= 0) return undefined;
  const ip = trimmed.slice(0, lastColon).replace(/^\[|\]$/g, "");
  const port = trimmed.slice(lastColon + 1);
  if (!/^\d{1,5}$/.test(port) || isIP(ip) === 0) return undefined;
  return ip;
}

interface ClientIpSource {
  mode: "local" | "aws";
  header: (name: string) => string | undefined;
  /** Hono `c.env`: Node server bindings locally, Lambda event bindings on AWS. */
  env: unknown;
}

function pick(obj: unknown, ...path: string[]): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

/**
 * Client IP for rate limiting. X-Forwarded-For / X-Real-IP are client-controlled and never read.
 * AWS: CloudFront-Viewer-Address (set by CloudFront, forwarded by the /api/* origin request policy),
 * else the API Gateway source IP. Local: the TCP socket's remote address.
 */
export function resolveClientIp(source: ClientIpSource): string {
  if (source.mode === "aws") {
    const viewer = ipFromViewerAddress(source.header("cloudfront-viewer-address"));
    if (viewer) return viewer;
    const sourceIp = pick(source.env, "event", "requestContext", "http", "sourceIp");
    return typeof sourceIp === "string" && sourceIp.length > 0 ? sourceIp : "unknown";
  }
  const remote = pick(source.env, "incoming", "socket", "remoteAddress");
  return typeof remote === "string" && remote.length > 0 ? remote : "unknown";
}
