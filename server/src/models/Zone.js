const mongoose = require('mongoose');

const polygonSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['Polygon'],
    required: true,
    default: 'Polygon',
  },
  coordinates: {
    type: [[[Number]]], // Array of linear rings of [lng, lat]
    required: true,
  },
}, { _id: false });

const zoneSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    trim: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  region: {
    type: String,
    required: true,
    default: 'Tamil Nadu',
  },
  authority: {
    type: String,
    default: 'DTCP',
    trim: true,
  },
  jurisdictionLevel: {
    type: String,
    enum: ['state', 'authority', 'special_area', 'zone'],
    default: 'zone',
  },
  status: {
    type: String,
    enum: ['draft', 'active', 'archived'],
    default: 'draft',
  },
  source: {
    type: String,
    required: true,
  },
  sourceUrl: {
    type: String,
    required: true,
  },
  sourceReference: {
    type: String,
    required: true,
  },
  effectiveDate: {
    type: Date,
    required: true,
  },
  effectiveUntil: {
    type: Date,
    default: null,
  },
  geometry: {
    type: polygonSchema,
    required: true,
  },
}, { timestamps: true });

// Crucial geospatial index for fast Point/Polygon-in-Zone intersection queries
zoneSchema.index({ geometry: '2dsphere' });

module.exports = mongoose.model('Zone', zoneSchema);

