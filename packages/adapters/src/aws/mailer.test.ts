import { beforeEach, describe, expect, it } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { SESClient, SendEmailCommand, SendRawEmailCommand } from "@aws-sdk/client-ses";
import { AwsSesMailer, buildRawMime } from "./mailer.js";

const sesMock = mockClient(SESClient);

describe("AwsSesMailer", () => {
  beforeEach(() => {
    sesMock.reset();
  });

  it("sends List-Unsubscribe headers via SendRawEmail (RFC 8058)", async () => {
    sesMock.on(SendRawEmailCommand).resolves({ MessageId: "raw-1" });
    const mailer = new AwsSesMailer({
      defaultFrom: "noreply@school.test",
      client: new SESClient({ region: "us-east-1" }),
    });
    const result = await mailer.send({
      to: "lead@school.test",
      subject: "Your score",
      text: "Hello",
      headers: {
        "List-Unsubscribe": "<https://app.test/api/public/unsubscribe?token=abc>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    expect(result.messageId).toBe("raw-1");
    expect(sesMock.commandCalls(SendEmailCommand)).toHaveLength(0);
    const data = sesMock.commandCalls(SendRawEmailCommand)[0]?.args[0].input.RawMessage?.Data;
    if (!data) throw new Error("expected raw message data");
    const raw = Buffer.from(data).toString("utf8");
    expect(raw).toContain(
      "List-Unsubscribe: <https://app.test/api/public/unsubscribe?token=abc>\r\n",
    );
    expect(raw).toContain("List-Unsubscribe-Post: List-Unsubscribe=One-Click\r\n");
    expect(raw).toContain(Buffer.from("Hello").toString("base64"));
  });

  it("uses SendEmail when no custom headers are set", async () => {
    sesMock.on(SendEmailCommand).resolves({ MessageId: "simple-1" });
    const mailer = new AwsSesMailer({
      defaultFrom: "noreply@school.test",
      client: new SESClient({ region: "us-east-1" }),
    });
    await mailer.send({ to: "a@school.test", subject: "Hi", text: "Body" });
    expect(sesMock.commandCalls(SendEmailCommand)).toHaveLength(1);
    expect(sesMock.commandCalls(SendRawEmailCommand)).toHaveLength(0);
  });

  it("rejects header injection", () => {
    expect(() =>
      buildRawMime({
        from: "noreply@school.test",
        to: "a@school.test",
        subject: "Hi\r\nBcc: victim@example.test",
        text: "x",
      }),
    ).toThrow(/CR or LF/);
  });
});
