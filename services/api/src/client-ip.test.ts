import { describe, expect, it } from "vitest";
import { ipFromViewerAddress, resolveClientIp } from "./client-ip.js";

const headers =
  (h: Record<string, string>) =>
  (name: string): string | undefined =>
    h[name.toLowerCase()];

describe("client IP", () => {
  it("parses IPv4 and IPv6 CloudFront-Viewer-Address values", () => {
    expect(ipFromViewerAddress("198.51.100.10:46532")).toBe("198.51.100.10");
    expect(ipFromViewerAddress("2001:db8:85a3::8a2e:370:7334:46532")).toBe(
      "2001:db8:85a3::8a2e:370:7334",
    );
    expect(ipFromViewerAddress("not-an-ip:80")).toBeUndefined();
    expect(ipFromViewerAddress("198.51.100.10")).toBeUndefined();
  });

  it("aws: prefers CloudFront-Viewer-Address, falls back to sourceIp, ignores XFF", () => {
    const env = { event: { requestContext: { http: { sourceIp: "130.176.0.9" } } } };
    expect(
      resolveClientIp({
        mode: "aws",
        header: headers({
          "cloudfront-viewer-address": "198.51.100.10:1234",
          "x-forwarded-for": "203.0.113.1",
        }),
        env,
      }),
    ).toBe("198.51.100.10");
    expect(
      resolveClientIp({
        mode: "aws",
        header: headers({ "x-forwarded-for": "203.0.113.1" }),
        env,
      }),
    ).toBe("130.176.0.9");
  });

  it("local: uses the socket address and ignores XFF", () => {
    expect(
      resolveClientIp({
        mode: "local",
        header: headers({ "x-forwarded-for": "203.0.113.1", "x-real-ip": "203.0.113.2" }),
        env: { incoming: { socket: { remoteAddress: "127.0.0.1" } } },
      }),
    ).toBe("127.0.0.1");
  });
});
