import { db } from '../db.js';
import { publishTo } from './connectors/index.js';

// Boucle de planification : publie automatiquement les posts dont le statut est
// "scheduled" et dont l'heure de publication est atteinte. Un post n'arrive en
// "scheduled" qu'après validation humaine — l'automatisation ne court-circuite
// donc jamais l'étape d'approbation.
async function publishOnePost(post) {
  const platforms = JSON.parse(post.platforms || '[]');
  const results = [];
  for (const platform of platforms) {
    const account = db.prepare('SELECT * FROM social_accounts WHERE clinic_id = ? AND platform = ?')
      .get(post.clinic_id, platform);
    if (!account) {
      db.prepare('INSERT INTO publish_log (post_id, platform, status, detail) VALUES (?, ?, ?, ?)')
        .run(post.id, platform, 'error', `Aucun compte ${platform} connecté.`);
      results.push({ platform, status: 'error' });
      continue;
    }
    const r = await publishTo(platform, { account, post });
    db.prepare('INSERT INTO publish_log (post_id, platform, status, external_id, detail) VALUES (?, ?, ?, ?, ?)')
      .run(post.id, platform, r.status, r.external_id || null, r.detail || null);
    results.push({ platform, ...r });
  }
  if (results.length && results.every((r) => r.status === 'success')) {
    db.prepare("UPDATE posts SET status = 'published', published_at = datetime('now') WHERE id = ?")
      .run(post.id);
    console.log(`[scheduler] post #${post.id} publié (${platforms.join(', ')})`);
  }
}

export function startScheduler(intervalMs = 60_000) {
  const tick = async () => {
    const due = db.prepare(`
      SELECT * FROM posts
      WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= datetime('now')
    `).all();
    for (const post of due) {
      try { await publishOnePost(post); }
      catch (e) { console.error(`[scheduler] post #${post.id}:`, e.message); }
    }
  };
  setInterval(tick, intervalMs);
  console.log(`[scheduler] démarré (vérification toutes les ${intervalMs / 1000}s)`);
}
