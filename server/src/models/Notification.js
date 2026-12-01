import mongoose from 'mongoose';

// In-app record of every email we send, so the UI can show a notification list
// and the demo can link to the Ethereal preview of each mail.
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    toEmail: String,
    subject: String,
    body: String,
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    previewUrl: String,
  },
  { timestamps: true }
);

export default mongoose.model('Notification', notificationSchema);
