const mongoose = require('mongoose');

const webhookEndpointSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  url: {
    type: String,
    required: true,
    trim: true,
  },
  secret: {
    type: String,
    required: true,
  },
  events: {
    type: [String],
    default: ['feasibility.completed', 'report.pdf_ready'],
  },
  active: {
    type: Boolean,
    default: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('WebhookEndpoint', webhookEndpointSchema);
