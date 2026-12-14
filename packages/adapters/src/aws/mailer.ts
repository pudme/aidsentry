import { randomUUID } from "node:crypto";
import { SESClient, SendEmailCommand, SendRawEmailCommand } from "@aws-sdk/client-ses";
import type { EmailMessage, Mailer } from "@aidsentry/core";

export interface AwsSesMailerOptions {
  region?: string;
  defaultFrom: string;
  client?: SESClient;
}

const HEADER_NAME = /^[A-Za-z0-9-]+$/;

/** Rejects CR/LF so caller-supplied values cannot inject extra headers. */
function headerValue(value: string): string {
  if (/[\r\n]/.test(value)) {
    throw new Error("Email header values must not contain CR or LF");
  }
  return value;
}

function encodeWord(value: string): string {
  return /^[\x20-\x7e]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function base64Lines(value: string): string {
  return (
    Buffer.from(value, "utf8")
      .toString("base64")
      .match(/.{1,76}/g)
      ?.join("\r\n") ?? ""
  );
}

export function buildRawMime(message: EmailMessage & { from: string }): string {
  const lines = [
    `From: ${headerValue(message.from)}`,
    `To: ${headerValue(message.to)}`,
    `Subject: ${encodeWord(headerValue(message.subject))}`,
    "MIME-Version: 1.0",
  ];
  for (const [name, value] of Object.entries(message.headers ?? {})) {
    if (!HEADER_NAME.test(name)) {
      throw new Error(`Invalid email header name: ${name}`);
    }
    lines.push(`${name}: ${headerValue(value)}`);
  }

  if (message.html) {
    const boundary = `aidsentry-${randomUUID()}`;
    lines.push(
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(message.text),
      `--${boundary}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(message.html),
      `--${boundary}--`,
      "",
    );
  } else {
    lines.push(
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(message.text),
      "",
    );
  }
  return lines.join("\r\n");
}

export class AwsSesMailer implements Mailer {
  private readonly client: SESClient;
  private readonly defaultFrom: string;

  constructor(options: AwsSesMailerOptions) {
    this.client = options.client ?? new SESClient({ region: options.region ?? "us-east-1" });
    this.defaultFrom = options.defaultFrom;
  }

  async send(message: EmailMessage): Promise<{ messageId: string }> {
    const from = message.from ?? this.defaultFrom;

    // SES v1 SendEmail cannot set custom headers; List-Unsubscribe needs a raw MIME message.
    if (message.headers && Object.keys(message.headers).length > 0) {
      const result = await this.client.send(
        new SendRawEmailCommand({
          Source: from,
          Destinations: [message.to],
          RawMessage: { Data: Buffer.from(buildRawMime({ ...message, from }), "utf8") },
        }),
      );
      return { messageId: result.MessageId ?? "unknown" };
    }

    const result = await this.client.send(
      new SendEmailCommand({
        Source: from,
        Destination: { ToAddresses: [message.to] },
        Message: {
          Subject: { Data: message.subject, Charset: "UTF-8" },
          Body: {
            Text: { Data: message.text, Charset: "UTF-8" },
            ...(message.html ? { Html: { Data: message.html, Charset: "UTF-8" } } : {}),
          },
        },
      }),
    );
    return { messageId: result.MessageId ?? "unknown" };
  }
}
