import { type NotificationEmailTrigger } from "./notificationPreferences";

type SenderPalette = {
  bg: string;
  primary: string;
  accent: string;
};

const DEFAULT_PALETTE: SenderPalette = {
  bg: "#FFF8F1",
  primary: "#FB7185",
  accent: "#22C55E",
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeEmailData(data: EmailData): EmailData {
  return {
    ...data,
    recipientName: escapeHtml(data.recipientName),
    senderName: data.senderName ? escapeHtml(data.senderName) : undefined,
    themeName: data.themeName ? escapeHtml(data.themeName) : undefined,
    scheduledTime: data.scheduledTime ? escapeHtml(data.scheduledTime) : undefined,
    deleteAt: data.deleteAt ? escapeHtml(data.deleteAt) : undefined,
    partnerName: data.partnerName ? escapeHtml(data.partnerName) : undefined,
  };
}

export type EmailData = {
  mode?: "solo" | "shared";
  recipientName: string;
  senderName?: string;
  themeName?: string;
  /** Each player brings their own themes, so `themeName` is only the sender's. */
  isOwnWordsChallenge?: boolean;
  scheduledTime?: string;
  deleteAt?: string;
  hoursLeft?: number;
  graceHoursLeft?: number;
  completedCount?: number;
  totalCount?: number;
  partnerName?: string;
  minutesBefore?: number;
  senderPalette?: SenderPalette;
};

function subjectSender(data: EmailData): string {
  return data.senderName ?? "Someone mysterious";
}

const SUBJECT_TEMPLATES = new Map<NotificationEmailTrigger, (data: EmailData) => string>([
  ["immediate_challenge_invite", data => `${subjectSender(data)} just threw down the gauntlet!`],
  ["weekly_goal_invite", data => `${subjectSender(data)} dares you to a weekly goal`],
  ["weekly_goal_locked", data => `${subjectSender(data)} locked the weekly goal`],
  ["weekly_goal_accepted", data => `${subjectSender(data)} is IN -- weekly goal locked!`],
  ["weekly_goal_daily_reminder", data => data.hoursLeft === 0 ? "Weekly goal ends today" : `${data.hoursLeft ?? 0}h left on your weekly goal`],
  ["weekly_goal_grace_period_reminder", data => `Still time left -- ${data.graceHoursLeft ?? 0}h to save this goal`],
  ["weekly_goal_draft_expiring", () => "Your weekly goal draft expires in 24 hours"],
  ["weekly_goal_reminder_1", data => `Tick tock -- ${data.hoursLeft ?? 0}h left on your goal!`],
  ["weekly_goal_reminder_2", () => "Last chance! Your weekly goal is almost up"],
]);

export function getSubjectForTrigger(trigger: NotificationEmailTrigger, data: EmailData): string {
  const render = SUBJECT_TEMPLATES.get(trigger);
  return render ? render(data) : "Something's happening on Language Duel";
}

type EmailBody = { heading: string; body: string; cta: string };

const BODY_TEMPLATES = new Map<NotificationEmailTrigger, (data: EmailData) => EmailBody>([
  ["immediate_challenge_invite", (data) => {
    const sender = data.senderName ?? "Someone";
    const theme = data.themeName ?? "a mystery theme";
    if (data.isOwnWordsChallenge) {
      return {
        heading: `${sender} is calling you out!`,
        body: `${sender} started an Own Words Duel. They play <strong>${theme}</strong> and you play your own words. Pick your language and themes, then find out who knows theirs better.`,
        cta: "Pick your words",
      };
    }
    return {
      heading: `${sender} is calling you out!`,
      body: `Think you know <strong>${theme}</strong>? ${sender} doesn't think so. They just challenged you to a duel and the clock is ticking. Don't leave them hanging!`,
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_invite", (data) => {
    const sender = data.senderName ?? "Someone";
    return {
      heading: "You've been challenged",
      body: `${sender} wants to team up (or compete?) on a weekly goal. Think you can keep up? Open the app to see the details and make it official.`,
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_locked", (data) => {
    const sender = data.senderName ?? "Someone";
    const progress = `<strong>${data.completedCount ?? 0}/${data.totalCount ?? 0}</strong>`;
    return {
      heading: "Your partner locked in",
      body: `${sender} just locked their side of the weekly goal. You're at ${progress} themes. Open the app and lock too when you're ready.`,
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_accepted", (data) => {
    const sender = data.senderName ?? "Someone";
    const time = data.scheduledTime ?? "a scheduled time";
    return {
      heading: "Let's gooo!",
      body: `${sender} accepted your weekly goal invite! The goal is locked and runs until <strong>${time}</strong>. Time to show them what you're made of.`,
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_daily_reminder", (data) => {
    const partner = data.partnerName ?? "your rival";
    const progress = `<strong>${data.completedCount ?? 0}/${data.totalCount ?? 0}</strong>`;
    const deadline = data.scheduledTime ?? "the deadline";
    if (data.mode === "solo") {
      return {
        heading: "Weekly goal countdown",
        body: `Your weekly goal ends at <strong>${deadline}</strong>. You're at ${progress} themes. Keep the momentum going.`,
        cta: "Open Language Duel",
      };
    }
    return {
      heading: "Weekly goal countdown",
      body: `Your weekly goal with ${partner} ends at <strong>${deadline}</strong>. You are at ${progress} themes. Open the app to keep the momentum going.`,
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_grace_period_reminder", (data) => {
    const partner = data.partnerName ?? "your rival";
    const progress = `<strong>${data.completedCount ?? 0}/${data.totalCount ?? 0}</strong>`;
    const graceHours = data.graceHoursLeft ?? 0;
    const deleteAt = data.deleteAt ?? "the deadline";
    if (data.mode === "solo") {
      return {
        heading: "Grace period, but still winnable",
        body: `Your weekly goal is in its grace period. You still have <strong>${graceHours} hours</strong> to finish it. Complete all themes and defeat the boss before it is permanently removed at <strong>${deleteAt}</strong>. You're currently at ${progress} themes.`,
        cta: "Open Language Duel",
      };
    }
    return {
      heading: "Grace period, but still winnable",
      body: `Your weekly goal with ${partner} is in its grace period. You still have <strong>${graceHours} hours</strong> to finish it. Complete all themes and defeat the boss before it is permanently removed at <strong>${deleteAt}</strong>. You're currently at ${progress} themes.`,
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_draft_expiring", (_data) => {
    return {
      heading: "Draft expires soon",
      body: "Your weekly goal draft expires in <strong>24 hours</strong>. Lock it or it will be removed.",
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_reminder_1", (data) => {
    const partner = data.partnerName ?? "your rival";
    const progress = `<strong>${data.completedCount ?? 0}/${data.totalCount ?? 0}</strong>`;
    const hours = data.hoursLeft ?? 0;
    if (data.mode === "solo") {
      return {
        heading: "The clock is ticking!",
        body: `You have <strong>${hours} hours</strong> left. You're at ${progress} themes. Keep going.`,
        cta: "Open Language Duel",
      };
    }
    return {
      heading: "The clock is ticking!",
      body: `You and ${partner} have <strong>${hours} hours</strong> left. You're at ${progress} themes. Don't let this one slip away!`,
      cta: "Open Language Duel",
    };
  }],
  ["weekly_goal_reminder_2", (data) => {
    const partner = data.partnerName ?? "your rival";
    const progress = `<strong>${data.completedCount ?? 0}/${data.totalCount ?? 0}</strong>`;
    if (data.mode === "solo") {
      return {
        heading: "This is it -- final stretch!",
        body: `Your weekly goal expires soon. You're sitting at ${progress} themes. Sprint to the finish line!`,
        cta: "Open Language Duel",
      };
    }
    return {
      heading: "This is it -- final stretch!",
      body: `Your goal with ${partner} expires soon. You're sitting at ${progress} themes. Sprint to the finish line!`,
      cta: "Open Language Duel",
    };
  }],
]);

export function getBodyForTrigger(trigger: NotificationEmailTrigger, data: EmailData): EmailBody {
  const render = BODY_TEMPLATES.get(trigger);
  if (render) return render(data);
  return {
    heading: "Something's up!",
    body: "There's a new update waiting for you on Language Duel. Hop in and check it out.",
    cta: "Open Language Duel",
  };
}

export function renderNotificationEmail(
  trigger: NotificationEmailTrigger,
  data: EmailData,
  options: { appUrl: string }
): { subject: string; html: string } {
  const subject = getSubjectForTrigger(trigger, data);
  const safeData = escapeEmailData(data);
  const { heading, body, cta } = getBodyForTrigger(trigger, safeData);
  const p = data.senderPalette ?? DEFAULT_PALETTE;
  const appUrl = escapeHtml(options.appUrl);
  const safeSubject = escapeHtml(subject);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeSubject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${p.bg}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${p.bg};">
    <tr>
      <td align="center" style="padding: 32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08);">
          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, ${p.primary}, ${p.accent}); padding: 32px 40px; text-align: center;">
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.3px;">Language Duel</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="background-color: #ffffff; padding: 40px 40px 16px 40px;">
              <h2 style="margin: 0 0 8px 0; font-size: 20px; font-weight: 700; color: ${p.primary};">${heading}</h2>
              <p style="margin: 0 0 4px 0; font-size: 15px; color: #888; font-weight: 500;">Hey ${safeData.recipientName},</p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #ffffff; padding: 8px 40px 32px 40px;">
              <p style="margin: 0; font-size: 16px; line-height: 1.6; color: #333333;">${body}</p>
            </td>
          </tr>
          <!-- CTA Button -->
          <tr>
            <td style="background-color: #ffffff; padding: 0 40px 40px 40px;" align="center">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="border-radius: 12px; background: linear-gradient(135deg, ${p.primary}, ${p.accent});">
                    <a href="${appUrl}" target="_blank" style="display: inline-block; padding: 14px 36px; font-size: 16px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 12px; letter-spacing: 0.2px;">${cta}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Divider -->
          <tr>
            <td style="background-color: #ffffff; padding: 0 40px;">
              <div style="height: 1px; background: linear-gradient(90deg, transparent, ${p.primary}33, transparent);"></div>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #ffffff; padding: 24px 40px 32px 40px; text-align: center; border-radius: 0 0 16px 16px;">
              <p style="margin: 0 0 8px 0; font-size: 13px; color: #999;">Sent with love from <a href="${appUrl}" style="color: ${p.primary}; text-decoration: none; font-weight: 600;">Language Duel</a></p>
              <p style="margin: 0; font-size: 12px; color: #bbb;">You're getting this because someone poked you. Blame them, not us.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}
