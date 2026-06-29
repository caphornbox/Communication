import { Router } from 'express';
import { db } from '../db.js';
import { generateStrategy, generatePostContent } from '../services/ai.js';

const router = Router();

const STATUSES = ['draft', 'pending_review', 'approved', 'scheduled', 'published', 'rejected'];

function hydrate(post) {
  if (!post) return post;
  try { post.platforms = JSON.parse(post.platforms || '[]'); } catch { post.platforms = []; }
  return post;
}

function touch(id) {
  db.prepare("UPDATE posts SET updated_at = datetime('now') WHERE id = ?").run(id);
}

// Liste des posts, filtrable par clinique et statut.
router.get('/', (req, res) => {
  const { clinic_id, status } = req.query;
  let sql = `SELECT p.*, c.name AS clinic_name, c.specialty FROM posts p
             JOIN clinics c ON c.id = p.clinic_id WHERE 1=1`;
  const args = [];
  if (clinic_id) { sql += ' AND p.clinic_id = ?'; args.push(clinic_id); }
  if (status) { sql += ' AND p.status = ?'; args.push(status); }
  sql += ' ORDER BY p.updated_at DESC';
  res.json(db.prepare(sql).all(...args).map(hydrate));
});

router.get('/:id', (req, res) => {
  const post = hydrate(db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id));
  if (!post) return res.status(404).json({ error: 'Post introuvable' });
  post.log = db.prepare('SELECT * FROM publish_log WHERE post_id = ? ORDER BY created_at DESC').all(post.id);
  res.json(post);
});

// Créer un post (brouillon) manuellement.
router.post('/', (req, res) => {
  const { clinic_id, topic, caption, hashtags, visual_prompt, visual_url, platforms, scheduled_at } = req.body;
  const clinic = db.prepare('SELECT * FROM clinics WHERE id = ?').get(clinic_id);
  if (!clinic) return res.status(400).json({ error: 'clinic_id invalide' });
  if (!topic) return res.status(400).json({ error: 'topic requis' });
  const info = db.prepare(`
    INSERT INTO posts (clinic_id, topic, caption, hashtags, visual_prompt, visual_url, platforms, scheduled_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(clinic_id, topic, caption || null, hashtags || null, visual_prompt || null,
    visual_url || null, JSON.stringify(platforms || []), scheduled_at || null);
  res.status(201).json(hydrate(db.prepare('SELECT * FROM posts WHERE id = ?').get(info.lastInsertRowid)));
});

// Stratégie : génère N sujets pour une clinique (renvoyés, non persistés tant que non choisis).
router.post('/strategy', async (req, res) => {
  const { clinic_id, count } = req.body;
  const clinic = db.prepare('SELECT * FROM clinics WHERE id = ?').get(clinic_id);
  if (!clinic) return res.status(400).json({ error: 'clinic_id invalide' });
  const topics = await generateStrategy(clinic, Math.min(Number(count) || 6, 12));
  res.json({ clinic_id, topics });
});

// Génère le contenu (légende, hashtags, brief visuel) pour un post existant.
router.post('/:id/generate', async (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post introuvable' });
  const clinic = db.prepare('SELECT * FROM clinics WHERE id = ?').get(post.clinic_id);
  const platform = (JSON.parse(post.platforms || '[]')[0]) || 'instagram';
  const content = await generatePostContent(clinic, post.topic, platform);
  db.prepare('UPDATE posts SET caption = ?, hashtags = ?, visual_prompt = ? WHERE id = ?')
    .run(content.caption, content.hashtags, content.visual_prompt, post.id);
  touch(post.id);
  res.json(hydrate(db.prepare('SELECT * FROM posts WHERE id = ?').get(post.id)));
});

// Mise à jour générique (édition de la légende, visuel, planning, plateformes...).
router.put('/:id', (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post introuvable' });
  const f = req.body;
  db.prepare(`
    UPDATE posts SET topic = ?, caption = ?, hashtags = ?, visual_prompt = ?, visual_url = ?,
      platforms = ?, scheduled_at = ? WHERE id = ?
  `).run(
    f.topic ?? post.topic, f.caption ?? post.caption, f.hashtags ?? post.hashtags,
    f.visual_prompt ?? post.visual_prompt, f.visual_url ?? post.visual_url,
    f.platforms ? JSON.stringify(f.platforms) : post.platforms,
    f.scheduled_at ?? post.scheduled_at, post.id);
  touch(post.id);
  res.json(hydrate(db.prepare('SELECT * FROM posts WHERE id = ?').get(post.id)));
});

// Transition de statut (workflow de validation humaine).
router.post('/:id/status', (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post introuvable' });
  const { status, review_notes } = req.body;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Statut invalide' });
  db.prepare('UPDATE posts SET status = ?, review_notes = ? WHERE id = ?')
    .run(status, review_notes ?? post.review_notes, post.id);
  touch(post.id);
  res.json(hydrate(db.prepare('SELECT * FROM posts WHERE id = ?').get(post.id)));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

export default router;
