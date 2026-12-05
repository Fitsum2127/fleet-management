import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import auditRoutes from './auditRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import lookupRoutes from './lookupRoutes.js';

const router = Router();

router.get('/health', (req, res) => res.json({ status: 'ok' }));
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/audit-logs', auditRoutes);
router.use('/notifications', notificationRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/lookups', lookupRoutes);

// Every file in routes/modules exports `basePath` and a default router and is mounted automatically.
const modulesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'modules');
if (fs.existsSync(modulesDir)) {
  const files = fs.readdirSync(modulesDir).filter((f) => f.endsWith('.js')).sort();
  for (const file of files) {
    const mod = await import(pathToFileURL(path.join(modulesDir, file)).href);
    if (mod.basePath && mod.default) {
      router.use(mod.basePath, mod.default);
      console.log(`   mounted /api${mod.basePath}`);
    }
  }
}

export default router;