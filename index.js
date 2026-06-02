import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import webhookRouter from './src/routes/webhook.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS and JSON parsing middlewares
app.use(cors());
app.use(express.json());

// Main status endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'online',
    message: 'Hadiya Facebook AI Bot Server is running.',
    timestamp: new Date().toISOString()
  });
});

// Mount Facebook Webhook handlers (GET & POST /webhook)
app.use('/', webhookRouter);

// Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('❌ Unhandled Server Error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: err.message
  });
});

// Start listening if not running as a Vercel serverless function and not in local test mode
const isTestMode = process.argv[1] && process.argv[1].includes('test-local');

if (!isTestMode && (process.env.NODE_ENV !== 'production' || !process.env.VERCEL)) {
  app.listen(PORT, () => {
    console.log(`🚀 Server is listening at http://localhost:${PORT}`);
    console.log(`🔗 Facebook Webhook Verification URL: http://localhost:${PORT}/webhook`);
  });
}

export default app;
