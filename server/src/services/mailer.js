import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporterPromise;

function getTransporter() {
  if (!transporterPromise) {
    transporterPromise = (async () => {
      if (env.smtp.host) {
        return nodemailer.createTransport({
          host: env.smtp.host,
          port: env.smtp.port,
          auth: { user: env.smtp.user, pass: env.smtp.pass },
        });
      }
      const account = await nodemailer.createTestAccount(); // Ethereal
      return nodemailer.createTransport({
        host: account.smtp.host,
        port: account.smtp.port,
        secure: account.smtp.secure,
        auth: { user: account.user, pass: account.pass },
      });
    })().catch((err) => {
      transporterPromise = undefined; // allow retry on next send
      throw err;
    });
  }
  return transporterPromise;
}

export async function sendMail({ to, subject, text }) {
  const transporter = await getTransporter();
  const info = await transporter.sendMail({ from: env.mailFrom, to, subject, text });
  return { previewUrl: nodemailer.getTestMessageUrl(info) || null };
}
