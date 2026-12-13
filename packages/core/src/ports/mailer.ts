export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
}

export interface Mailer {
  send(message: EmailMessage): Promise<{ messageId: string }>;
}
