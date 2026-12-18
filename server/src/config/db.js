const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<')) {
    console.error('[DB] MONGODB_URI is missing or still contains a placeholder.');
    return false;
  }

  try {
    await mongoose.connect(uri);
    console.log('[DB] Connected to MongoDB successfully.');
    return true;
  } catch (err) {
    console.error('[DB] Connection error:', err.message);
    return false;
  }
}

module.exports = { connectDB };

