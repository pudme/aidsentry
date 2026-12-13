import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import type { EmailMessage, Mailer } from "@aidsentry/core";

export interface AwsSesMailerOptions {
  region?: string;
  defaultFrom: string;
  client?: SESClient;
}

export class AwsSesMailer implements Mailer {
  private readonly client: SESClient;
  private readonly defaultFrom: string;

  constructor(options: AwsSesMailerOptions) {
    this.client = options.client ?? new SESClient({ region: options.region ?? "us-east-1" });
    this.defaultFrom = options.defaultFrom;
  }

  async send(message: EmailMessage): Promise<{ messageId: string }> {
    const result = await this.client.send(
      new SendEmailCommand({
        Source: message.from ?? this.defaultFrom,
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
