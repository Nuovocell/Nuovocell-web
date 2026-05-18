const TOKEN = process.env.SANITY_TOKEN;
const PROJECT_ID = 'wwy5bykm';
const DATASET = 'production';
const API_V = '2024-01-01';
const DOC_ID = 'configuracion-principal';

/**
 * Campos editables vía este endpoint:
 *   tasaInterna, margenCasheaBajo, margenCasheaAlto, umbralCashea, margenKrece
 *
 * NO toca tasaCambio (BCV) — esa va por /api/admin/update-tasa
 */
const ALLOWED_FIELDS = [
  'tasaInterna',
  'margenCasheaBajo',
  'margenCasheaAlto',
  'umbralCashea',
  'margenKrece',
];

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { password, ...fields } = req.body || {};
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'nuovocell2024';

  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }

  if (!TOKEN) {
    return res.status(500).json({ error: 'Token de Sanity no configurado' });
  }

  // Filtrar y validar campos permitidos
  const set = {};
  for (const key of ALLOWED_FIELDS) {
    if (fields[key] === undefined || fields[key] === null || fields[key] === '') continue;
    const v = parseFloat(fields[key]);
    if (!isFinite(v) || v < 0) {
      return res.status(400).json({ error: `Valor inválido para ${key}: ${fields[key]}` });
    }
    // Sanity check: márgenes razonables (0–5 = 0%–500%)
    if (key.startsWith('margen') && v > 5) {
      return res.status(400).json({ error: `${key} demasiado alto (máximo 5 = 500%). Recibido: ${v}` });
    }
    set[key] = v;
  }

  if (Object.keys(set).length === 0) {
    return res.status(400).json({ error: 'No se recibieron campos válidos para actualizar' });
  }

  // Asegurar que el documento existe (sin tocar campos existentes)
  const ensureRes = await fetch(
    `https://${PROJECT_ID}.api.sanity.io/v${API_V}/data/mutate/${DATASET}`,
    {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mutations: [{
          createIfNotExists: {
            _id: DOC_ID,
            _type: 'configuracion',
            mostrarBs: true,
            labelMoneda: 'Bs.',
          }
        }]
      }),
    }
  );

  if (!ensureRes.ok) {
    const err = await ensureRes.json();
    console.error('[Precios] Error createIfNotExists:', err);
    return res.status(500).json({ error: 'Error al asegurar documento' });
  }

  // Patch solo los campos enviados
  const r = await fetch(
    `https://${PROJECT_ID}.api.sanity.io/v${API_V}/data/mutate/${DATASET}`,
    {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mutations: [{ patch: { id: DOC_ID, set } }]
      }),
    }
  );

  const data = await r.json();

  if (r.ok) {
    console.log('[Precios] Configuración actualizada:', set);
    return res.status(200).json({ success: true, updated: set });
  } else {
    console.error('[Precios] Error:', data);
    return res.status(500).json({ error: 'Error al actualizar en Sanity' });
  }
};
