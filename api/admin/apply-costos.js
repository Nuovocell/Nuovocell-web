const TOKEN = process.env.SANITY_TOKEN;
const PROJECT_ID = 'wwy5bykm';
const DATASET = 'production';
const API_V = '2024-01-01';

/**
 * Aplica costoUSD en lote a productos. Recibe JSON:
 *   {
 *     password: '...',
 *     updates: [{ _id: 'xxx', costoUSD: 85.95, unsetPrecio: true }, ...]
 *   }
 *
 * Por seguridad:
 *   - Requiere password
 *   - Máximo 500 productos por request
 *   - Solo permite modificar costoUSD y (opcional) unset precio
 *   - No crea productos nuevos
 */
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { password, updates } = req.body || {};
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'nuovocell2024';

  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }
  if (!TOKEN) {
    return res.status(500).json({ error: 'Token de Sanity no configurado' });
  }
  if (!Array.isArray(updates) || updates.length === 0) {
    return res.status(400).json({ error: 'No se recibieron actualizaciones' });
  }
  if (updates.length > 500) {
    return res.status(400).json({ error: 'Máximo 500 productos por request' });
  }

  // Validar y construir mutations
  const mutations = [];
  for (const u of updates) {
    if (!u._id || typeof u._id !== 'string') {
      return res.status(400).json({ error: `_id inválido en update` });
    }
    const costo = parseFloat(u.costoUSD);
    if (!isFinite(costo) || costo < 0 || costo > 100000) {
      return res.status(400).json({ error: `costoUSD inválido para ${u._id}: ${u.costoUSD}` });
    }

    const patch = {
      id: u._id,
      set: { costoUSD: Math.round(costo * 100) / 100 }
    };
    if (u.unsetPrecio) {
      patch.unset = ['precio'];
    }
    mutations.push({ patch });
  }

  // Aplicar en una sola transacción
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
    console.log(`[Costos] Aplicados ${mutations.length} updates. Tx: ${data.transactionId}`);
    return res.status(200).json({
      success: true,
      updated: mutations.length,
      transactionId: data.transactionId,
    });
  } else {
    console.error('[Costos] Error:', data);
    return res.status(500).json({
      error: 'Error al aplicar en Sanity',
      detail: data.error?.description || data.message,
    });
  }
};
