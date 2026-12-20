const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const feasibilityRoutes = require('./routes/feasibility');
const authRoutes = require('./routes/auth');
const reportsRoutes = require('./routes/reports');
const adminRoutes = require('./routes/admin');
const docsRoutes = require('./routes/docs');
const jobsRoutes = require('./routes/jobs');
const coverageRoutes = require('./routes/coverage');
const accountRoutes = require('./routes/account');
const publicApiRoutes = require('./routes/publicApi');
const integrationRoutes = require('./routes/integrations');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { apiRateLimit } = require('./middleware/rateLimit');
const { requestLogger } = require('./utils/logger');

const app = express();
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '100kb' }));
app.use(requestLogger);
app.use('/api', apiRateLimit);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/ready', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      status: 'not_ready',
      db: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
  try {
    await mongoose.connection.db.admin().ping();
    return res.json({
      status: 'ready',
      db: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      status: 'not_ready',
      db: 'error',
      error: err.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/api/docs', docsRoutes);
app.use('/api/coverage', coverageRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/feasibility', feasibilityRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/jobs', jobsRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/v1', publicApiRoutes);
app.use('/api/integrations', integrationRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
