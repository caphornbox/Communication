// Connecteur LinkedIn (Marketing / UGC Posts API).
// Publie en tant que page entreprise (organization URN dans external_id).
// En mode sandbox (PUBLISH_MODE != "live" ou pas de token), la publication est simulée.

const VERSION = process.env.LINKEDIN_API_VERSION || '202401';

export async function publishLinkedin({ account, post }) {
  const live = process.env.PUBLISH_MODE === 'live' && account.access_token && account.external_id;

  if (!live) {
    return {
      status: 'success',
      external_id: `sandbox_li_${post.id}_${Date.now()}`,
      detail: 'Mode sandbox : publication LinkedIn simulée (aucun token live configuré).',
    };
  }

  const author = account.external_id.startsWith('urn:')
    ? account.external_id
    : `urn:li:organization:${account.external_id}`;
  const text = [post.caption, post.hashtags].filter(Boolean).join('\n\n');

  const body = {
    author,
    commentary: text,
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };

  const res = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'authorization': `Bearer ${account.access_token}`,
      'LinkedIn-Version': VERSION,
      'X-Restli-Protocol-Version': '2.0.0',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    return { status: 'error', detail: `LinkedIn: ${res.status} ${await res.text()}` };
  }
  const id = res.headers.get('x-restli-id') || res.headers.get('x-linkedin-id') || 'unknown';
  return { status: 'success', external_id: id, detail: 'Publié sur LinkedIn.' };
}
