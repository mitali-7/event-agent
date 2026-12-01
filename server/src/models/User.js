import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const ROLES = ['employee', 'cmo', 'ceo'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: 'employee' },
    // E.164 format, used later to match WhatsApp senders to employees
    phone: { type: String, trim: true },
  },
  { timestamps: true }
);

userSchema.methods.checkPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.statics.hash = (plain) => bcrypt.hash(plain, 10);

userSchema.methods.toSafe = function () {
  return { id: this._id, name: this.name, email: this.email, role: this.role, phone: this.phone };
};

export default mongoose.model('User', userSchema);
