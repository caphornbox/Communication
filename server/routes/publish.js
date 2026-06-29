import { Router } from 'express';
import { db } from '../db.js';
import { publishTo } from '../services/connectors/index.js';

const router = Router();

// Publie un post sur ses plateformes cibles.
// Garde-fou : seuls les posts "approved" ou "scheduled" peuvent être publiés
// (validation humaine obligatoire — on ne publie jamais un brouillon).
router.post('/:id', async (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post introuvable' });

  if (!['approved', 'scheduled'].includes(post.status)) {
    return res.status(409).json({
      error: `Publication refusée : le post doit être approuvé (statut actuel : ${post.status}).`,
    });
  }

  const platforms = JSON.parse(post.platforms || '[]');
  if (!platforms.length) return res.status(400).json({ error: 'Aucune plateforme cible' });

  const results = [];
  for (const platform of platforms) {
    const account = db.prepare('SELECT * FROM social_accounts WHERE clinic_id = ? AND platform = ?')
      .get(post.clinic_id, platform);
    if (!account) {
      const detail = `Aucun compte ${platform} connecté pour cette clinique.`;
      db.prepare('INSERT INTO publish_log (post_id, platform, status, detail) VALUES (?, ?, ?, ?)')
        .run(post.id, platform, 'error', detail);
      results.push({ platform, status: 'error', detail });
      continue;
    }
    const r = await publishTo(platform, { account, post });
    db.prepare('INSERT INTO publish_log (post_id, platform, status, external_id, detail) VALUES (?, ?, ?, ?, ?)')
      .run(post.id, platform, r.status, r.external_id || null, r.detail || null);
    results.push({ platform, ...r });
  }

  const allOk = results.every((r) => r.status === 'success');
  if (allOk) {
    db.prepare("UPDATE posts SET status = 'published', published_at = datetime('now') WHERE id = ?")
      .run(post.id);
  }
  res.json({ post_id: post.id, published: allOk, results });
});

// File d'attente : posts approuvés/planifiés en attente de publication.
router.get('/queue/pending', (_req, res) => {
  const rows = db.prepare(`
    SELECT p.*, c.name AS clinic_name FROM posts p JOIN clinics c ON c.id = p.clinic_id
    WHERE p.status IN ('approved', 'scheduled') ORDER BY p.scheduled_at ASC NULLS LAST, p.updated_at ASC
  `).all();
  res.json(rows);
});

export default router;
