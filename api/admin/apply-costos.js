const TOKEN = process.env.SANITY_TOKEN;
const PROJECT_ID = 'wwy5bykm';
const DATASET = 'production';
const API_V = '2024-01-01';

/**
 * Aplica costos en lote a Sanity. Recibe JSON:
 *   {
 *     password: '...',
 *     updates: [{ _id, costoUSD, unsetPrecio }, ...],    // existentes
 *     creates: [{ nombre, costoUSD, marca, categoria, slug }, ...]  // nuevos
 *   }
 *
 * Seguridad:
 *   - Password obligatorio
 *   - Máximo 500 operaciones combinadas
 *   - Los productos creados quedan ocultos (disponible: false) hasta que
 *     alguien los complete en Sanity
 */

const MARCAS_VALIDAS = ['Apple', 'Samsung', 'Xiaomi / Redmi', 'Honor', 'Infinix', 'Tecno', 'Itel', 'Huawei', 'Dell', 'HP', 'Lenovo', 'Otro'];
const CATEGORIAS_VALIDAS = ['smartphones', 'laptops', 'accesorios', 'tablets', 'internet', 'usados', 'repuestos', 'filamentos'];

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { password, updates = [], creates = [] } = req.body || {};
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'nuovocell2024';

  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }
  if (!TOKEN) {
    return res.status(500).json({ error: 'Token de Sanity no configurado' });
  }
  if (updates.length === 0 && creates.length === 0) {
    return res.status(400).json({ error: 'No se recibieron operaciones' });
  }
  if (updates.length + creates.length > 500) {
    return res.status(400).json({ error: 'Máximo 500 operaciones por request' });
  }

  const mutations = [];

  // ===== UPDATES =====
  for (const u of updates) {
    if (!u._id || typeof u._id !== 'string') {
      return res.status(400).json({ error: '_id inválido en update' });
    }
    const costo = parseFloat(u.costoUSD);
    if (!isFinite(costo) || costo < 0 || costo > 100000) {
      return res.status(400).json({ error: `costoUSD inválido para ${u._id}: ${u.costoUSD}` });
    }
    const patch = {
      id: u._id,
      set: { costoUSD: Math.round(costo * 100) / 100 }
    };
    if (u.unsetPrecio) patch.unset = ['precio'];
    mutations.push({ patch });
  }

  // ===== CREATES =====
  const slugsEnBatch = new Set();
  for (const c of creates) {
    const nombre = String(c.nombre || '').trim();
    if (!nombre || nombre.length > 200) {
      return res.status(400).json({ error: `Nombre inválido: ${nombre}` });
    }
    const costo = parseFloat(c.costoUSD);
    if (!isFinite(costo) || costo <= 0 || costo > 100000) {
      return res.status(400).json({ error: `costoUSD inválido para "${nombre}": ${c.costoUSD}` });
    }
    const marca = c.marca && MARCAS_VALIDAS.includes(c.marca) ? c.marca : 'Otro';
    const categoria = c.categoria && CATEGORIAS_VALIDAS.includes(c.categoria) ? c.categoria : 'smartphones';
    const slug = String(c.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
    if (!slug) {
      return res.status(400).json({ error: `Slug inválido para "${nombre}"` });
    }
    if (slugsEnBatch.has(slug)) {
      return res.status(400).json({ error: `Slug duplicado en el batch: ${slug}` });
    }
    slugsEnBatch.add(slug);

    mutations.push({
      create: {
        _type: 'producto',
        nombre,
        slug: { _type: 'slug', current: slug },
        categoria,
        marca,
        costoUSD: Math.round(costo * 100) / 100,
        disponible: false,  // OCULTO del catálogo público hasta que el equipo lo complete
        esNuevo: true,      // marca visual en Sanity Studio
      }
    });
  }

  // ===== APLICAR =====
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
    console.log(`[Costos] ${updates.length} updates + ${creates.length} creates. Tx: ${data.transactionId}`);
    return res.status(200).json({
      success: true,
      updated: updates.length,
      created: creates.length,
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
