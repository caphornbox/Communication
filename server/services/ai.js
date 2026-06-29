// Génération de contenu : stratégie éditoriale, légendes, hashtags, brief visuel.
// Utilise l'API Claude si ANTHROPIC_API_KEY est défini, sinon un générateur
// de secours basé sur des templates pour que le hub tourne sans configuration.

const API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-4-8';

async function callClaude(system, user, maxTokens = 1500) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.content?.[0]?.text ?? '';
}

function safeJson(text, fallback) {
  try {
    const match = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    return match ? JSON.parse(match[0]) : fallback;
  } catch {
    return fallback;
  }
}

const SPECIALTY_THEMES = {
  esthetique: [
    'Présentation d\'un soin signature', 'Avant/après (anonymisé & consenti)',
    'Conseils prévention & routine', 'Témoignage patient', 'Coulisses de la clinique',
    'Nouveauté technologique', 'Mythes & vérités sur un acte', 'Rencontre avec le praticien',
  ],
  ophtalmologie: [
    'Prévention de la santé visuelle', 'Chirurgie réfractive expliquée',
    'Dépistage & examens', 'Conseils écrans & fatigue oculaire', 'Témoignage patient',
    'Nouvel équipement de diagnostic', 'Idées reçues sur la vue', 'Présentation de l\'équipe',
  ],
  medical: [
    'Conseil prévention', 'Parcours de soin expliqué', 'Présentation d\'une spécialité',
    'Témoignage patient', 'Coulisses & équipe', 'Innovation médicale', 'FAQ patients',
    'Information de santé publique',
  ],
  default: [
    'Présentation de service', 'Conseil santé', 'Témoignage', 'Coulisses',
    'Innovation', 'FAQ', 'Équipe', 'Prévention',
  ],
};

// ─── Stratégie : calendrier de N sujets de posts ───────────────────────────
export async function generateStrategy(clinic, count = 6) {
  if (API_KEY) {
    const system =
      `Tu es directeur de la communication pour des structures médicales. ` +
      `Tu respectes la déontologie médicale française : pas de promesse de résultat, ` +
      `ton informatif et rassurant, jamais racoleur. Réponds en JSON strict.`;
    const user =
      `Clinique : ${clinic.name} (${clinic.specialty}), ${clinic.city || ''}.\n` +
      `Ton de marque : ${clinic.brand_tone || 'professionnel et rassurant'}.\n` +
      `Audience : ${clinic.audience || 'patients adultes'}.\n` +
      `Propose ${count} sujets de posts variés et conformes. ` +
      `Format JSON: [{"topic": "...", "angle": "...", "platform_hint": "instagram|linkedin"}]`;
    try {
      const text = await callClaude(system, user);
      const arr = safeJson(text, null);
      if (Array.isArray(arr) && arr.length) return arr.slice(0, count);
    } catch (e) {
      console.warn('[ai] strategy fallback:', e.message);
    }
  }
  // Fallback templates
  const themes = SPECIALTY_THEMES[clinic.specialty] || SPECIALTY_THEMES.default;
  return Array.from({ length: count }, (_, i) => ({
    topic: themes[i % themes.length],
    angle: `Adapté à ${clinic.name} — ${clinic.brand_tone || 'ton rassurant'}`,
    platform_hint: i % 2 === 0 ? 'instagram' : 'linkedin',
  }));
}

// ─── Légende + hashtags + brief visuel pour un sujet ───────────────────────
export async function generatePostContent(clinic, topic, platform = 'instagram') {
  if (API_KEY) {
    const system =
      `Tu rédiges pour les réseaux sociaux de structures médicales, en français, ` +
      `dans le respect de la déontologie (pas de promesse de résultat, pas de prix racoleur). ` +
      `Réponds en JSON strict.`;
    const user =
      `Clinique : ${clinic.name} (${clinic.specialty}). Ton : ${clinic.brand_tone || 'professionnel'}.\n` +
      `Réseau : ${platform}. Sujet : "${topic}".\n` +
      `Rédige une publication. Format JSON: ` +
      `{"caption": "...", "hashtags": ["#...", ...], "visual_prompt": "brief visuel détaillé pour un designer"}`;
    try {
      const text = await callClaude(system, user);
      const obj = safeJson(text, null);
      if (obj?.caption) {
        return {
          caption: obj.caption,
          hashtags: Array.isArray(obj.hashtags) ? obj.hashtags.join(' ') : (obj.hashtags || ''),
          visual_prompt: obj.visual_prompt || '',
        };
      }
    } catch (e) {
      console.warn('[ai] content fallback:', e.message);
    }
  }
  // Fallback template
  const tone = clinic.brand_tone || 'professionnel et rassurant';
  const caption =
    `${topic} ✨\n\n` +
    `Chez ${clinic.name}, nous mettons notre expertise au service de votre santé. ` +
    `Notre équipe vous accompagne avec un suivi personnalisé et à l'écoute.\n\n` +
    `📍 ${clinic.city || 'Prenez rendez-vous'} — contactez-nous pour en savoir plus.`;
  const base = (clinic.specialty || 'sante').replace(/[^a-z]/gi, '');
  const hashtags = [`#${base}`, '#santé', '#prévention', `#${clinic.name.replace(/\s+/g, '')}`, '#bienêtre']
    .join(' ');
  const visual_prompt =
    `Visuel ${platform} pour "${topic}". Style ${tone}, couleurs de marque ${clinic.brand_colors || 'sobres'}. ` +
    `Composition épurée, lumineuse, médicale et premium. Espace pour logo et texte court.`;
  return { caption, hashtags, visual_prompt };
}

export const isLiveAI = () => Boolean(API_KEY);
