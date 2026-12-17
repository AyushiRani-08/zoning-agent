const mongoose = require('mongoose');

const ruleSchema = new mongoose.Schema({
  zoneCode: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  zoneName: {
    type: String,
    required: true,
  },
  region: {
    type: String,
    default: 'Tamil Nadu',
    trim: true,
  },
  industryCategory: {
    type: String,
    default: 'Green & Orange industries',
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
  minRoadWidthM: {
    type: Number,
    default: 7.0,
  },
  maxHeightM: {
    type: Number,
    default: 18.30,
  },
  groundCoveragePct: {
    type: Number,
    default: 60,
  },
  setbacks: {
    front: { type: Number, required: true },
    side: { type: Number, required: true },
    rear: { type: Number, required: true },
  },
  conditions: [{
    label: String,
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
  status: {
    type: String,
    enum: ['draft', 'active', 'archived'],
    default: 'active',
  },
  effectiveDate: {
    type: Date,
    default: () => new Date('2019-02-04'),
  },
}, { timestamps: true });

module.exports = mongoose.model('Rule', ruleSchema);

