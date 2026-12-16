import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import meetingAssistantHandler from './api/meeting-assistant.js';
import turnIceServersHandler from './api/turn-ice-servers.js';
import turnCredentialsHandler from './api/turn-credentials.js';
import motoSeguroSmsHandler from './api/moto-seguro-sms.js';
import motoSeguroPinHandler from './api/moto-seguro-pin.js';
import motoSeguroFamilyTrackingHandler from './api/moto-seguro-family-tracking.js';
import motoSeguroTripHandler from './api/moto-seguro-trip.js';
import mfIdentityHandler from './api/mf-identity.js';
import mfProfileShareHandler from './api/mf-profile-share.js';
import pilotHandler from './api/pilot.js';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  // Server-side API routes
  app.all('/api/meeting-assistant', async (req, res) => {
    await meetingAssistantHandler(req, res);
  });

  app.all('/api/turn-ice-servers', async (req, res) => {
    await turnIceServersHandler(req, res);
  });

  app.all('/api/turn-credentials', async (req, res) => {
    await turnCredentialsHandler(req, res);
  });

  app.all('/api/moto-seguro-sms', async (req, res) => {
    await motoSeguroSmsHandler(req, res);
  });

  app.all('/api/moto-seguro-pin', async (req, res) => {
    await motoSeguroPinHandler(req, res);
  });

  app.all('/api/moto-seguro-family-tracking', async (req, res) => {
    await motoSeguroFamilyTrackingHandler(req, res);
  });

  app.all('/api/moto-seguro-trip', async (req, res) => {
    await motoSeguroTripHandler(req, res);
  });

  app.all('/api/mf-identity', async (req, res) => {
    await mfIdentityHandler(req, res);
  });

  app.all('/api/mf-profile-share', async (req, res) => {
    await mfProfileShareHandler(req, res);
  });

  app.all('/api/pilot', async (req, res) => {
    await pilotHandler(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
