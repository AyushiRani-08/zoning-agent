const mongoose = require('mongoose');

const regulatoryAlertSchema = new mongoose.Schema({
  state: { type: String, required: true, trim: true },
  authority: { type: String, required: true, trim: true },
  documentTitle: { type: String, required: true },
  sourceUrl: { type: String, required: true, index: true },
  contentHash: { type: String, required: true },
  etag: { type: String, default: null },
  lastModified: { type: String, default: null },
  changeDetected: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['pending_review', 'acknowledged', 'applied'],
    default: 'pending_review',
  },
  checkedAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('RegulatoryAlert', regulatoryAlertSchema);
