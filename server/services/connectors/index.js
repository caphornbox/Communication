import { publishInstagram } from './instagram.js';
import { publishLinkedin } from './linkedin.js';

const CONNECTORS = {
  instagram: publishInstagram,
  linkedin: publishLinkedin,
};

export const supportedPlatforms = Object.keys(CONNECTORS);

// Publie un post sur une plateforme donnée via le bon connecteur.
export async function publishTo(platform, { account, post }) {
  const fn = CONNECTORS[platform];
  if (!fn) return { status: 'error', detail: `Plateforme non supportée : ${platform}` };
  try {
    return await fn({ account, post });
  } catch (e) {
    return { status: 'error', detail: e.message };
  }
}
