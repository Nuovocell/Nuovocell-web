const TOKEN = process.env.SANITY_TOKEN;
const PROJECT_ID = 'wwy5bykm';
const DATASET = 'production';
const API_V = '2024-01-01';

const MARCAS_VALIDAS = ['Apple', 'Samsung', 'Xiaomi / Redmi', 'Honor', 'Infinix', 'Tecno', 'Itel', 'Huawei', 'Dell', 'HP', 'Lenovo', 'Otro'];
const CATEGORIAS_VALIDAS = ['iphone', 'smartphones', 'laptops', 'accesorios', 'tablets', 'internet', 'usados', 'repuestos', 'filamentos'];

const CAMPOS_PERMITIDOS_SET = new Set([
  'nombre', 'slug', 'categoria', 'marca', 'descripcion',
  'costoUSD', 'precio', 'precioAnterior', 'pvpTienda',
  'disponible', 'destacado', 'esOferta', 'esNuevo',
  'orden',
]);
const CAMPOS_PERMITIDOS_UNSET = new Set([
  'marca', 'descripcion', 'costoUSD', 'precio', 'precioAnterior', 'pvpTienda',
]);

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const {
    password,
    updates = [],
    creates = [],
    updatesFull = [],
    createsFull = [],
    hideIds = [],
  } = req.body || {};

  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'nuovocell2024';
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Contraseña incorrecta' });
  if (!TOKEN) return res.status(500).json({ error: 'Token de Sanity no configurado' });

  const totalOps = updates.length + creates.length + updatesFull.length + createsFull.length + hideIds.length;
  if (totalOps === 0) return res.status(400).json({ error: 'No se recibieron operaciones' });
  if (totalOps > 500) return res.status(400).json({ error: 'Máximo 500 operaciones por request' });

  const mutations = [];
  const errors = [];
  const slugsEnBatch = new Set();

  // ===== UPDATES (legacy: solo costoUSD) =====
  for (const u of updates) {
    if (!u._id) { errors.push('Update sin _id'); continue; }
    const costo = parseFloat(u.costoUSD);
    if (!isFinite(costo) || costo < 0 || costo > 100000) {
      errors.push(`costoUSD inválido para ${u._id}`); continue;
    }
    const patch = { id: u._id, set: { costoUSD: round2(costo) } };
    if (u.unsetPrecio) patch.unset = ['precio'];
    mutations.push({ patch });
  }

  // ===== CREATES (legacy) =====
  for (const c of creates) {
    const v = validarCreateLegacy(c, slugsEnBatch);
    if (v.error) { errors.push(v.error); continue; }
    mutations.push({ create: v.doc });
  }

  // ===== UPDATES FULL (round-trip) =====
  for (const u of updatesFull) {
    if (!u._id || typeof u._id !== 'string') { errors.push('updateFull sin _id'); continue; }
    const patch = { id: u._id };
    const sets = {};
    const unsets = [];

    for (const [k, v] of Object.entries(u.sets || {})) {
      if (!CAMPOS_PERMITIDOS_SET.has(k)) continue;
      if (k === 'marca' && v && !MARCAS_VALIDAS.includes(v)) continue;
      if (k === 'categoria' && v && !CATEGORIAS_VALIDAS.includes(v)) {
        errors.push(`Categoría inválida en ${u._id}: ${v}`); continue;
      }
      if (k === 'costoUSD' || k === 'precio' || k === 'precioAnterior' || k === 'pvpTienda') {
        const n = parseFloat(v);
        if (!isFinite(n) || n < 0 || n > 100000) {
          errors.push(`${k} inválido en ${u._id}: ${v}`); continue;
        }
        sets[k] = round2(n);
      } else if (k === 'slug' && v && typeof v === 'object' && v.current) {
        const slug = sanitizeSlug(v.current);
        if (slug) sets.slug = { _type: 'slug', current: slug };
      } else {
        sets[k] = v;
      }
    }

    for (const k of (u.unsets || [])) {
      if (CAMPOS_PERMITIDOS_UNSET.has(k)) unsets.push(k);
    }

    if (Object.keys(sets).length > 0) patch.set = sets;
    if (unsets.length > 0) patch.unset = unsets;
    if (patch.set || patch.unset) mutations.push({ patch });
  }

  // ===== CREATES FULL (round-trip) =====
  for (const c of createsFull) {
    const v = validarCreateFull(c.doc, slugsEnBatch);
    if (v.error) { errors.push(v.error); continue; }
    mutations.push({ create: v.doc });
  }

  // ===== HIDE (faltantes en Excel) =====
  for (const id of hideIds) {
    if (!id || typeof id !== 'string') continue;
    mutations.push({ patch: { id, set: { disponible: false } } });
  }

  if (mutations.length === 0) {
    return res.status(400).json({ error: 'No hay mutaciones válidas', errors });
  }

  try {
    const r = await fetch(
      `https://${PROJECT_ID}.api.sanity.io/v${API_V}/data/mutate/${DATASET}`,
      {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mutations }),
      }
    );
    const data = await r.json();
    if (r.ok) {
      console.log(`[Costos] u=${updates.length}+${updatesFull.length} c=${creates.length}+${createsFull.length} hide=${hideIds.length}. Tx: ${data.transactionId}`);
      return res.status(200).json({
        success: true,
        updated: updates.length + updatesFull.length,
        created: creates.length + createsFull.length,
        hidden: hideIds.length,
        transactionId: data.transactionId,
        warnings: errors,
      });
    } else {
      console.error('[Costos] Sanity error:', data);
      return res.status(500).json({
        error: 'Error al aplicar en Sanity',
        detail: data.error?.description || data.message,
      });
    }
  } catch (e) {
    console.error('[Costos] Fetch error:', e);
    return res.status(500).json({ error: 'Error de red contra Sanity' });
  }
};

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function sanitizeSlug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
}

function validarCreateLegacy(c, slugsEnBatch) {
  const nombre = String(c.nombre || '').trim();
  if (!nombre || nombre.length > 200) return { error: `Nombre inválido: ${nombre}` };
  const costo = parseFloat(c.costoUSD);
  if (!isFinite(costo) || costo <= 0 || costo > 100000) return { error: `costoUSD inválido en "${nombre}"` };
  const marca = c.marca && MARCAS_VALIDAS.includes(c.marca) ? c.marca : 'Otro';
  const categoria = c.categoria && CATEGORIAS_VALIDAS.includes(c.categoria) ? c.categoria : 'smartphones';
  const slug = sanitizeSlug(c.slug);
  if (!slug) return { error: `Slug inválido en "${nombre}"` };
  if (slugsEnBatch.has(slug)) return { error: `Slug duplicado: ${slug}` };
  slugsEnBatch.add(slug);
  return {
    doc: {
      _type: 'producto', nombre, slug: { _type: 'slug', current: slug },
      categoria, marca, costoUSD: round2(costo),
      disponible: false, esNuevo: true,
    }
  };
}

function validarCreateFull(doc, slugsEnBatch) {
  if (!doc || typeof doc !== 'object') return { error: 'createFull sin doc' };
  if (doc._type !== 'producto') return { error: '_type debe ser producto' };
  const nombre = String(doc.nombre || '').trim();
  if (!nombre || nombre.length > 200) return { error: `Nombre inválido: ${nombre}` };
  if (!doc.slug || !doc.slug.current) return { error: `Slug faltante en "${nombre}"` };
  const slug = sanitizeSlug(doc.slug.current);
  if (!slug) return { error: `Slug inválido en "${nombre}"` };
  if (slugsEnBatch.has(slug)) return { error: `Slug duplicado: ${slug}` };
  slugsEnBatch.add(slug);
  if (!CATEGORIAS_VALIDAS.includes(doc.categoria)) return { error: `Categoría inválida en "${nombre}": ${doc.categoria}` };

  const clean = {
    _type: 'producto',
    nombre,
    slug: { _type: 'slug', current: slug },
    categoria: doc.categoria,
  };
  if (doc.marca && MARCAS_VALIDAS.includes(doc.marca)) clean.marca = doc.marca;
  if (doc.descripcion) clean.descripcion = String(doc.descripcion);
  for (const k of ['costoUSD', 'precio', 'precioAnterior', 'pvpTienda']) {
    if (doc[k] !== undefined && doc[k] !== null) {
      const n = parseFloat(doc[k]);
      if (isFinite(n) && n >= 0 && n <= 100000) clean[k] = round2(n);
    }
  }
  for (const k of ['disponible', 'destacado', 'esOferta', 'esNuevo']) {
    if (doc[k] !== undefined) clean[k] = !!doc[k];
  }
  if (clean.disponible === undefined) clean.disponible = true;
  return { doc: clean };
}
