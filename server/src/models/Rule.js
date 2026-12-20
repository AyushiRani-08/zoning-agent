const mongoose = require('mongoose');

const sourceDocumentSchema = new mongoose.Schema({
  key: { type: String, required: true },
  title: { type: String, required: true },
  url: { type: String, required: true },
  reference: { type: String, required: true },
  effectiveDate: { type: Date, required: true },
}, { _id: false });

const ruleSchema = new mongoose.Schema({
  ruleVersion: {
    type: String,
    required: true,
    unique: true,
  },
  zoneCode: {
    type: String,
    required: true,
    trim: true,
  },
  zoneName: {
    type: String,
    required: true,
  },
  applicability: {
    type: String,
    required: true,
  },
  region: {
    type: String,
    required: true,
    trim: true,
  },
  industryCategory: {
    type: String,
    required: true,
  },
  permittedUses: [{
    type: String,
    trim: true,
  }],
  conditionalUses: [{
    type: String,
    trim: true,
  }],
  far: {
    type: Number,
    required: true,
  },
  farBasis: {
    type: String,
    required: true,
  },
  minRoadWidthM: {
    type: Number,
    required: true,
  },
  maxHeightM: {
    type: Number,
    required: true,
  },
  groundCoveragePct: {
    type: Number,
    default: null,
  },
  setbacks: {
    front: { type: Number, required: true },
    side: { type: Number, required: true },
    rear: { type: Number, required: true },
  },
  conditions: [{
    label: String,
    intendedUses: [String],
    minRoadWidthM: Number,
    maxRoadWidthM: Number,
    minPlotAreaSqM: Number,
    maxPlotAreaSqM: Number,
    far: Number,
    groundCoveragePct: Number,
    maxHeightM: Number,
    setbacks: {
      front: Number,
      side: Number,
      rear: Number,
    },
  }],
  parking: {
    type: mongoose.Schema.Types.Mixed,
  },
  source: {
    type: String,
    required: true,
  },
  sourceDocuments: {
    type: [sourceDocumentSchema],
    required: true,
    validate: (documents) => documents.length > 0,
  },
  fieldSources: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  status: {
    type: String,
    enum: ['draft', 'active', 'archived'],
    default: 'draft',
  },
  effectiveDate: {
    type: Date,
    required: true,
  },
  effectiveUntil: {
    type: Date,
    default: null,
  },
}, { timestamps: true });

ruleSchema.index({ zoneCode: 1, status: 1, effectiveDate: -1 });

module.exports = mongoose.model('Rule', ruleSchema);

