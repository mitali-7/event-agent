import 'dotenv/config';

const required = ['MONGODB_URI', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing env var: ${key}`);
}

export const env = {
  port: process.env.PORT || 5001,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  groq: { apiKey: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL },
  webhookSecret: process.env.WEBHOOK_SECRET,
  allowPastEvents: process.env.ALLOW_PAST_EVENTS === 'true', // testing only
  mailFrom: process.env.MAIL_FROM || '"Event Agent" <no-reply@event-agent.local>',
  // Leave SMTP_HOST empty to use Ethereal (fake inbox with preview links)
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
};
