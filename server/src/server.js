require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/db');
const { getJwtSecret } = require('./config/security');

const port = process.env.PORT || 4000;

async function bootstrap() {
  getJwtSecret();
  const connected = await connectDB();
  if (!connected) throw new Error('CONFIGURATION_ERROR: MongoDB connection is required to serve rule-backed assessments.');
  app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
}

bootstrap();
