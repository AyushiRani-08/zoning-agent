const mongoose = require('mongoose');

const polygonSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['Polygon'],
    required: true,
    default: 'Polygon',
  },
  coordinates: {
    type: [[[Number]]],
    required: true,
  },
}, { _id: false });

const environmentalFeatureSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['flood', 'crz', 'water_body', 'forest', 'heritage'],
    required: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  region: {
    type: String,
    default: 'India',
    trim: true,
  },
  bufferM: {
    type: Number,
    default: 0,
  },
  severity: {
    type: String,
    enum: ['prohibited', 'conditional'],
    default: 'conditional',
  },
  source: {
    type: String,
    required: true,
  },
  geometry: {
    type: polygonSchema,
    required: true,
  },
}, { timestamps: true });

environmentalFeatureSchema.index({ geometry: '2dsphere' });

module.exports = mongoose.model('EnvironmentalFeature', environmentalFeatureSchema);
