import { Router } from 'express';
import { db } from '../db.js';
import { supportedPlatforms } from '../services/connectors/index.js';

const router = Router();

// Liste des cliniques avec le nombre de comptes connectés et de posts.
router.get('/', (_req, res) => {
  const clinics = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM social_accounts a WHERE a.clinic_id = c.id) AS accounts,
      (SELECT COUNT(*) FROM posts p WHERE p.clinic_id = c.id) AS posts
    FROM clinics c ORDER BY c.created_at DESC
  `).all();
  res.json(clinics);
});

router.get('/:id', (req, res) => {
  const clinic = db.prepare('SELECT * FROM clinics WHERE id = ?').get(req.params.id);
  if (!clinic) return res.status(404).json({ error: 'Clinique introuvable' });
  clinic.social_accounts = db.prepare('SELECT * FROM social_accounts WHERE clinic_id = ?').all(clinic.id);
  res.json(clinic);
});

router.post('/', (req, res) => {
  const { name, specialty, city, brand_tone, brand_colors, audience } = req.body;
  if (!name || !specialty) return res.status(400).json({ error: 'name et specialty sont requis' });
  const info = db.prepare(`
    INSERT INTO clinics (name, specialty, city, brand_tone, brand_colors, audience)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name, specialty, city || null, brand_tone || null, brand_colors || null, audience || null);
  res.status(201).json(db.prepare('SELECT * FROM clinics WHERE id = ?').get(info.lastInsertRowid));
});

router.put('/:id', (req, res) => {
  const clinic = db.prepare('SELECT * FROM clinics WHERE id = ?').get(req.params.id);
  if (!clinic) return res.status(404).json({ error: 'Clinique introuvable' });
  const { name, specialty, city, brand_tone, brand_colors, audience } = req.body;
  db.prepare(`
    UPDATE clinics SET name = ?, specialty = ?, city = ?, brand_tone = ?, brand_colors = ?, audience = ?
    WHERE id = ?
  `).run(name ?? clinic.name, specialty ?? clinic.specialty, city ?? clinic.city,
    brand_tone ?? clinic.brand_tone, brand_colors ?? clinic.brand_colors,
    audience ?? clinic.audience, clinic.id);
  res.json(db.prepare('SELECT * FROM clinics WHERE id = ?').get(clinic.id));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM clinics WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

// ─── Comptes sociaux (connexion / déconnexion) ─────────────────────────────
router.post('/:id/accounts', (req, res) => {
  const clinic = db.prepare('SELECT * FROM clinics WHERE id = ?').get(req.params.id);
  if (!clinic) return res.status(404).json({ error: 'Clinique introuvable' });
  const { platform, handle, external_id, access_token } = req.body;
  if (!supportedPlatforms.includes(platform)) {
    return res.status(400).json({ error: `Plateforme non supportée : ${platform}` });
  }
  if (!handle) return res.status(400).json({ error: 'handle requis' });
  db.prepare(`
    INSERT INTO social_accounts (clinic_id, platform, handle, external_id, access_token)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(clinic_id, platform) DO UPDATE SET
      handle = excluded.handle, external_id = excluded.external_id,
      access_token = excluded.access_token, status = 'connected'
  `).run(clinic.id, platform, handle, external_id || null, access_token || null);
  res.status(201).json(db.prepare('SELECT * FROM social_accounts WHERE clinic_id = ?').all(clinic.id));
});

router.delete('/:id/accounts/:platform', (req, res) => {
  db.prepare('DELETE FROM social_accounts WHERE clinic_id = ? AND platform = ?')
    .run(req.params.id, req.params.platform);
  res.status(204).end();
});

export default router;
