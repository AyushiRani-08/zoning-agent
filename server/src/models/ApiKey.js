const mongoose = require('mongoose');
const crypto = require('crypto');

const apiKeySchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  keyPrefix: {
    type: String,
    required: true,
  },
  keyHash: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  plan: {
    type: String,
    enum: ['free', 'pilot', 'pro', 'enterprise'],
    default: 'free',
  },
  monthlyQuota: {
    type: Number,
    default: 25,
  },
  usedThisMonth: {
    type: Number,
    default: 0,
  },
  resetAt: {
    type: Date,
    default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  },
  active: {
    type: Boolean,
    default: true,
  },
}, { timestamps: true });

apiKeySchema.statics.hashKey = function hashKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey)).digest('hex');
};

module.exports = mongoose.model('ApiKey', apiKeySchema);
