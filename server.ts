/// <reference types="node" />

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import ytMusicHandler from './api/ytmusic.ts';
import trackHandler from './api/track.ts';
import adminStatsHandler from './api/admin-stats.ts';
import downloadHandler from './api/download.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Mount YouTube Music InnerTube proxy route
  app.all('/api/ytmusic', async (req, res) => {
    await ytMusicHandler(req, res);
  });

  // Mount anonymous install tracking and protected admin stats routes
  app.all('/api/track', async (req, res) => {
    await trackHandler(req, res);
  });

  app.all('/api/admin-stats', async (req, res) => {
    await adminStatsHandler(req, res);
  });

  // Mount offline song audio download proxy route
  app.all('/api/download', async (req, res) => {
    await downloadHandler(req, res);
  });

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EchoGlass server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EchoGlass server:', err);
  process.exit(1);
});
