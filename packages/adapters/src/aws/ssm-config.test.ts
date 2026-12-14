import { beforeEach, describe, expect, it } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { clearColdStartConfigCache, loadColdStartConfig } from "./ssm-config.js";

const ssmMock = mockClient(SSMClient);

describe("loadColdStartConfig", () => {
  beforeEach(() => {
    ssmMock.reset();
    clearColdStartConfigCache();
  });

  it("loads appUrl/fromEmail/supportEmail once and caches", async () => {
    ssmMock.on(GetParameterCommand).callsFake((input) => {
      const name = String(input.Name);
      if (name.endsWith("/appUrl")) return { Parameter: { Value: "https://d123.cloudfront.net" } };
      if (name.endsWith("/fromEmail")) return { Parameter: { Value: "noreply@school.test" } };
      if (name.endsWith("/supportEmail")) return { Parameter: { Value: "support@school.test" } };
      if (name.endsWith("/unsubscribeSigningSecret"))
        return { Parameter: { Value: "test-signing-secret" } };
      return { Parameter: { Value: "" } };
    });

    const client = new SSMClient({ region: "us-east-1" });
    const first = await loadColdStartConfig({
      appUrlParam: "/aidsentry/dev/appUrl",
      fromEmailParam: "/aidsentry/dev/fromEmail",
      supportEmailParam: "/aidsentry/dev/supportEmail",
      unsubscribeSigningSecretParam: "/aidsentry/dev/unsubscribeSigningSecret",
      client,
    });
    const second = await loadColdStartConfig({
      appUrlParam: "/aidsentry/dev/appUrl",
      fromEmailParam: "/aidsentry/dev/fromEmail",
      supportEmailParam: "/aidsentry/dev/supportEmail",
      unsubscribeSigningSecretParam: "/aidsentry/dev/unsubscribeSigningSecret",
      client,
    });

    expect(first).toEqual({
      appUrl: "https://d123.cloudfront.net",
      fromEmail: "noreply@school.test",
      supportEmail: "support@school.test",
      unsubscribeSigningSecret: "test-signing-secret",
    });
    expect(second).toBe(first);
    const calls = ssmMock.commandCalls(GetParameterCommand);
    expect(calls).toHaveLength(4);
    const secretCall = calls.find((call) =>
      String(call.args[0].input.Name).endsWith("/unsubscribeSigningSecret"),
    );
    expect(secretCall?.args[0].input.WithDecryption).toBe(true);
  });

  it("throws when a parameter is unset", async () => {
    ssmMock.on(GetParameterCommand).resolves({ Parameter: { Value: "unset" } });
    await expect(
      loadColdStartConfig({
        appUrlParam: "/aidsentry/dev/appUrl",
        fromEmailParam: "/aidsentry/dev/fromEmail",
        supportEmailParam: "/aidsentry/dev/supportEmail",
        unsubscribeSigningSecretParam: "/aidsentry/dev/unsubscribeSigningSecret",
        client: new SSMClient({ region: "us-east-1" }),
      }),
    ).rejects.toThrow(/missing or unset/);
  });
});
