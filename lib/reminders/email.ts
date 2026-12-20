import { PERSONAS, isPersonaId } from "@/lib/personas";
import type { MailMessage } from "@/lib/mailer";

/**
 * A calm, non-guilt check-in reminder. No streaks, no "don't break the chain",
 * no urgency. Explicitly okay to skip, and rest days count.
 */
export function reminderEmail(opts: { to: string; vibe: string; siteUrl: string }): MailMessage {
  const persona = PERSONAS[isPersonaId(opts.vibe) ? opts.vibe : "iron"];
  const checkIn = `${opts.siteUrl}/check-in`;
  const settings = `${opts.siteUrl}/settings#reminders`;
  const subject = "Your check-in, whenever you're ready";
  const lines = [
    "Hi,",
    "",
    "A gentle nudge: your one-minute check-in is open for today.",
    "Rest days, easy days and skipped days all count. There's nothing to catch up on.",
    "",
    `Check in: ${checkIn}`,
    "",
    `(${persona.name})`,
    "",
    "—",
    "You're getting this because you turned on daily reminders in Steady.",
    `Change the time, days or quiet hours, or turn them off: ${settings}`,
    "Steady offers training-load awareness only and doesn't diagnose any condition.",
  ];
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1d1f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:12px;padding:28px" cellpadding="0" cellspacing="0"><tr><td>
<p style="margin:0 0 12px;font-size:16px">Hi,</p>
<p style="margin:0 0 12px;font-size:16px;line-height:1.5">A gentle nudge: your one-minute check-in is open for today.</p>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5;color:#4a4a4f">Rest days, easy days and skipped days all count. There's nothing to catch up on.</p>
<p style="margin:0 0 28px"><a href="${esc(checkIn)}" style="display:inline-block;background:#1d1d1f;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">Open today's check-in</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#6b6b70">You're getting this because you turned on daily reminders in Steady.
<a href="${esc(settings)}" style="color:#6b6b70">Change the time, days or quiet hours, or turn them off</a>.<br>Steady offers training-load awareness only and doesn't diagnose any condition.</p>
</td></tr></table></td></tr></table></body></html>`;
  return {
    to: opts.to,
    subject,
    text: lines.join("\n"),
    html,
    headers: { "List-Unsubscribe": `<${settings}>` },
  };
}
