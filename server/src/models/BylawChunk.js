const mongoose = require('mongoose');

const bylawChunkSchema = new mongoose.Schema({
  region: {
    type: String,
    required: true,
    trim: true,
    index: true,
  },
  authority: {
    type: String,
    required: true,
    trim: true,
  },
  documentTitle: {
    type: String,
    required: true,
  },
  clauseRef: {
    type: String,
    required: true,
  },
  effectiveDate: {
    type: Date,
    required: true,
  },
  sourceUrl: {
    type: String,
    required: true,
  },
  text: {
    type: String,
    required: true,
  },
  embedding: {
    type: [Number],
    default: undefined,
  },
}, { timestamps: true });

bylawChunkSchema.index({ region: 1, clauseRef: 1 });

module.exports = mongoose.model('BylawChunk', bylawChunkSchema);
