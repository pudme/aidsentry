import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { EmailMessage, Mailer } from "@aidsentry/core";

export interface OutboxEmail extends EmailMessage {
  messageId: string;
  createdAt: string;
}

export class LocalMailer implements Mailer {
  constructor(
    private readonly outboxDir: string,
    private readonly defaultFrom: string,
  ) {}

  async send(message: EmailMessage): Promise<{ messageId: string }> {
    await mkdir(this.outboxDir, { recursive: true });
    const messageId = randomUUID();
    const record: OutboxEmail = {
      ...message,
      from: message.from ?? this.defaultFrom,
      messageId,
      createdAt: new Date().toISOString(),
    };
    const filePath = path.join(
      this.outboxDir,
      `${record.createdAt.replace(/[:.]/g, "-")}-${messageId}.json`,
    );
    await writeFile(filePath, JSON.stringify(record, null, 2), "utf8");
    return { messageId };
  }

  async list(): Promise<OutboxEmail[]> {
    await mkdir(this.outboxDir, { recursive: true });
    const files = (await readdir(this.outboxDir))
      .filter((name) => name.endsWith(".json"))
      .sort()
      .reverse();
    const emails: OutboxEmail[] = [];
    for (const file of files) {
      const raw = await readFile(path.join(this.outboxDir, file), "utf8");
      emails.push(JSON.parse(raw) as OutboxEmail);
    }
    return emails;
  }
}
