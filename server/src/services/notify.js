import Notification from '../models/Notification.js';
import { sendMail } from './mailer.js';

// Sends an email and stores an in-app notification for each recipient.
// Never throws: a mail failure must not break the approval flow.
export async function notify(recipients, { subject, text, event }) {
  const list = Array.isArray(recipients) ? recipients : [recipients];
  const unique = new Map(list.filter(Boolean).map((u) => [String(u._id), u]));

  await Promise.all(
    [...unique.values()].map(async (user) => {
      let previewUrl = null;
      try {
        ({ previewUrl } = await sendMail({ to: user.email, subject, text }));
      } catch (err) {
        console.error(`Mail to ${user.email} failed:`, err.message);
      }
      try {
        await Notification.create({
          user: user._id,
          toEmail: user.email,
          subject,
          body: text,
          event: event?._id,
          previewUrl,
        });
      } catch (err) {
        console.error('Notification save failed:', err.message);
      }
    })
  );
}
