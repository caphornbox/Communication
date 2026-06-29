import 'dotenv/config';
import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import clinicsRouter from './routes/clinics.js';
import postsRouter from './routes/posts.js';
import publishRouter from './routes/publish.js';
import { isLiveAI } from './services/ai.js';
import { startScheduler } from './services/scheduler.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    ai: isLiveAI() ? 'claude' : 'fallback-templates',
    publish_mode: process.env.PUBLISH_MODE || 'sandbox',
  });
});

app.use('/api/clinics', clinicsRouter);
app.use('/api/posts', postsRouter);
app.use('/api/publish', publishRouter);

app.use(express.static(join(__dirname, '..', 'public')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🏥  Hub de communication médicale`);
  console.log(`    http://localhost:${PORT}`);
  console.log(`    IA: ${isLiveAI() ? 'Claude API' : 'templates (fallback)'}`);
  console.log(`    Publication: ${process.env.PUBLISH_MODE || 'sandbox'}\n`);
  startScheduler();
});
