// Connecteur Instagram (Graph API).
// Publication réelle en 2 temps : création d'un media container puis publication.
// Nécessite un compte Business/Creator relié à une page Facebook + token longue durée.
// En mode sandbox (PUBLISH_MODE != "live" ou pas de token), la publication est simulée.

const VERSION = process.env.IG_GRAPH_API_VERSION || 'v21.0';

export async function publishInstagram({ account, post }) {
  const live = process.env.PUBLISH_MODE === 'live' && account.access_token && account.external_id;

  if (!live) {
    return {
      status: 'success',
      external_id: `sandbox_ig_${post.id}_${Date.now()}`,
      detail: 'Mode sandbox : publication Instagram simulée (aucun token live configuré).',
    };
  }

  const base = `https://graph.facebook.com/${VERSION}/${account.external_id}`;
  const caption = [post.caption, post.hashtags].filter(Boolean).join('\n\n');

  // 1) Créer le media container
  const createRes = await fetch(`${base}/media`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      image_url: post.visual_url,
      caption,
      access_token: account.access_token,
    }),
  });
  const createData = await createRes.json();
  if (!createRes.ok) {
    return { status: 'error', detail: `IG container: ${JSON.stringify(createData)}` };
  }

  // 2) Publier le container
  const pubRes = await fetch(`${base}/media_publish`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ creation_id: createData.id, access_token: account.access_token }),
  });
  const pubData = await pubRes.json();
  if (!pubRes.ok) {
    return { status: 'error', detail: `IG publish: ${JSON.stringify(pubData)}` };
  }

  return { status: 'success', external_id: pubData.id, detail: 'Publié sur Instagram.' };
}
