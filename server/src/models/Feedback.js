import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    attendee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    attendAgain: { type: Boolean, required: true },
    comments: String,
  },
  { timestamps: true }
);

// one feedback per attendee per event
feedbackSchema.index({ event: 1, attendee: 1 }, { unique: true });

export default mongoose.model('Feedback', feedbackSchema);
