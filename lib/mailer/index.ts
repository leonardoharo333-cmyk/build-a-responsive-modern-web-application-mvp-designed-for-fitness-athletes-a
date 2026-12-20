/** Minimal mail abstraction so reminders aren't tied to one provider. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}

export interface Mailer {
  readonly name: string;
  send(msg: MailMessage): Promise<{ id: string | null }>;
}

/** Resend over its HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
export class ResendMailer implements Mailer {
  readonly name = "resend";
  constructor(
    private apiKey: string,
    private from: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async send(msg: MailMessage) {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: this.from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html, headers: msg.headers }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { id: data.id ?? null };
  }
}

/** Development / dry runs: logs instead of sending. Never logs full addresses. */
export class ConsoleMailer implements Mailer {
  readonly name = "console";
  async send(msg: MailMessage) {
    const masked = msg.to.replace(/^(.).*(@.*)$/, "$1***$2");
    console.info(`[mail:console] to=${masked} subject="${msg.subject}"`);
    return { id: null };
  }
}

export function getMailer(): Mailer {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.REMINDER_FROM_EMAIL;
  return key && from ? new ResendMailer(key, from) : new ConsoleMailer();
}
