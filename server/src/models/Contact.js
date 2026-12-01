import mongoose from 'mongoose';

const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    company: String,
    phone: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    notes: String,
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    rawMessage: String,
    source: { type: String, default: 'whatsapp' },
  },
  { timestamps: true }
);

export default mongoose.model('Contact', contactSchema);
