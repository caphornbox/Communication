import { db } from './db.js';

// Données de démonstration : 3 structures (esthétique, ophtalmo, médical).
const clinics = [
  {
    name: 'Clinique Esthétique Lumière', specialty: 'esthetique', city: 'Paris',
    brand_tone: 'élégant, premium et rassurant', brand_colors: '#0A6E7C, #F4E9DD',
    audience: 'femmes et hommes 30-55 ans soucieux de leur image',
  },
  {
    name: 'Centre Ophtalmologique Vision+', specialty: 'ophtalmologie', city: 'Lyon',
    brand_tone: 'professionnel, pédagogique et rassurant', brand_colors: '#1B3A6B, #FFFFFF',
    audience: 'patients de tous âges, familles',
  },
  {
    name: 'Cabinet Médical Saint-Roch', specialty: 'medical', city: 'Montpellier',
    brand_tone: 'humain, accessible et fiable', brand_colors: '#2E7D32, #F1F8E9',
    audience: 'patients du quartier, familles',
  },
];

const insertClinic = db.prepare(`
  INSERT INTO clinics (name, specialty, city, brand_tone, brand_colors, audience)
  VALUES (@name, @specialty, @city, @brand_tone, @brand_colors, @audience)
`);
const insertAccount = db.prepare(`
  INSERT OR IGNORE INTO social_accounts (clinic_id, platform, handle, status)
  VALUES (?, ?, ?, 'connected')
`);

const existing = db.prepare('SELECT COUNT(*) AS n FROM clinics').get().n;
if (existing > 0) {
  console.log(`Base déjà initialisée (${existing} cliniques). Rien à faire.`);
} else {
  const tx = db.transaction(() => {
    for (const c of clinics) {
      const id = insertClinic.run(c).lastInsertRowid;
      const handle = '@' + c.name.toLowerCase().replace(/[^a-z]+/g, '');
      insertAccount.run(id, 'instagram', handle);
      insertAccount.run(id, 'linkedin', c.name);
    }
  });
  tx();
  console.log(`✅  ${clinics.length} cliniques de démo créées (avec comptes IG + LinkedIn en sandbox).`);
}
