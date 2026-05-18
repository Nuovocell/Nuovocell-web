const TOKEN = process.env.SANITY_TOKEN;
const PROJECT_ID = 'wwy5bykm';
const DATASET = 'production';
const API_V = '2024-01-01';
const DOC_ID = 'configuracion-principal';

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { tasa, password } = req.body || {};
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'nuovocell2024';

  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }

  const t = parseFloat(tasa);
  if (!t || isNaN(t) || t <= 0) {
    return res.status(400).json({ error: 'Tasa inválida' });
  }

  if (!TOKEN) {
    return res.status(500).json({ error: 'Token de Sanity no configurado' });
  }

  // IMPORTANTE: usar patch.set en vez de createOrReplace para no destruir
  // otros campos del documento (tasaInterna, márgenes, etc.)
  const mutations = [{
    patch: {
      id: DOC_ID,
      set: { tasaCambio: t }
    }
  }];

  // Si el documento no existe aún, lo creamos primero
  // (patch sobre un doc inexistente falla)
  const ensureRes = await fetch(
    `https://${PROJECT_ID}.api.sanity.io/v${API_V}/data/mutate/${DATASET}`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mutations: [{
          createIfNotExists: {
            _id: DOC_ID,
            _type: 'configuracion',
            tasaCambio: t,
            mostrarBs: true,
            labelMoneda: 'Bs.',
          }
        }]
      }),
    }
  );

  if (!ensureRes.ok) {
    const err = await ensureRes.json();
    console.error('[Tasa] Error createIfNotExists:', err);
    return res.status(500).json({ error: 'Error al asegurar documento' });
  }

  // Patch del campo específico
  const r = await fetch(
    `https://${PROJECT_ID}.api.sanity.io/v${API_V}/data/mutate/${DATASET}`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mutations }),
    }
  );

  const data = await r.json();

  if (r.ok) {
    console.log(`[Tasa] BCV actualizada a Bs. ${t}`);
    return res.status(200).json({ success: true, tasa: t });
  } else {
    console.error('[Tasa] Error:', data);
    return res.status(500).json({ error: 'Error al actualizar en Sanity' });
  }
};
