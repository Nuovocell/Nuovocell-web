/**
 * Excel Round-Trip Nuovocell
 * ---------------------------
 * Sistema para descargar todo el catálogo, editarlo en Excel, y subirlo de vuelta.
 *
 * Columnas (en orden):
 *   A: _id              (oculto/readonly — si está vacío = producto nuevo)
 *   B: Nombre           (obligatorio)
 *   C: Marca            (dropdown)
 *   D: Categoría        (dropdown, obligatorio)
 *   E: Costo USD        (número — si está, aplica fórmula)
 *   F: Precio manual    (número — solo se usa si Costo está vacío)
 *   G: Descripción
 *   H: Slug URL         (auto-generado si vacío)
 *   I: Disponible       (Sí/No)
 *   J: Destacado        (Sí/No)
 *   K: En oferta        (Sí/No)
 *   L: Nuevo            (Sí/No)
 *   M: Precio anterior  (número, para mostrar tachado)
 *   N: URL imagen       (opcional — vacío = conservar imagen actual)
 */

import { generarSlug } from './excelParser';

const MARCAS = ['Apple', 'Samsung', 'Xiaomi / Redmi', 'Honor', 'Infinix', 'Tecno', 'Itel', 'Huawei', 'Dell', 'HP', 'Lenovo', 'Otro'];
const CATEGORIAS = ['smartphones', 'laptops', 'accesorios', 'tablets', 'internet', 'usados', 'repuestos', 'filamentos'];

// Definición de columnas — single source of truth
export const COLUMNAS = [
  { key: '_id',            header: '_id',                width: 30, readonly: true,  hidden: false },
  { key: 'nombre',         header: 'Nombre *',           width: 38, required: true },
  { key: 'marca',          header: 'Marca',              width: 18, dropdown: MARCAS },
  { key: 'categoria',      header: 'Categoría *',        width: 16, required: true, dropdown: CATEGORIAS },
  { key: 'costoUSD',       header: 'Costo USD',          width: 12, tipo: 'number',
    descripcion: 'Si tiene valor, el precio se calcula automático' },
  { key: 'precio',         header: 'Precio manual USD',  width: 14, tipo: 'number',
    descripcion: 'Solo se usa si Costo está vacío' },
  { key: 'descripcion',    header: 'Descripción',        width: 40 },
  { key: 'slug',           header: 'Slug URL',           width: 22,
    descripcion: 'Vacío = se genera automático del nombre' },
  { key: 'disponible',     header: 'Disponible',         width: 11, tipo: 'bool', default: true },
  { key: 'destacado',      header: 'Destacado',          width: 11, tipo: 'bool' },
  { key: 'esOferta',       header: 'En oferta',          width: 11, tipo: 'bool' },
  { key: 'esNuevo',        header: 'Nuevo',              width: 8,  tipo: 'bool' },
  { key: 'precioAnterior', header: 'Precio antes',       width: 12, tipo: 'number',
    descripcion: 'Opcional, se muestra tachado' },
  { key: 'imagenURL',      header: 'URL imagen nueva',   width: 30,
    descripcion: 'Vacío = conservar imagen actual de Sanity' },
];

// ============== GENERAR EXCEL ==============

/**
 * Crea un workbook con todos los productos de Sanity listos para editar.
 * @param {Array} productos - resultado de queries.allProducts
 * @returns {Object} workbook de SheetJS
 */
export function generarExcelCatalogo(productos) {
  const XLSX = window.XLSX;
  if (!XLSX) throw new Error('SheetJS no cargado');

  // Fila 1: encabezados
  const headers = COLUMNAS.map(c => c.header);

  // Fila 2: descripciones / hints
  const hints = COLUMNAS.map(c => c.descripcion || '');

  // Fila 3+: productos
  const rows = productos.map(p => COLUMNAS.map(c => productoToCell(p, c)));

  const aoa = [headers, hints, ...rows];

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Anchos de columna
  ws['!cols'] = COLUMNAS.map(c => ({ wch: c.width }));

  // Bloquear primera columna (_id) visualmente con color de fondo gris
  // SheetJS Community no soporta styling completo, así que solo aplicamos
  // freeze de las primeras filas y columnas.
  ws['!freeze'] = { xSplit: 1, ySplit: 2 };

  // Validaciones de datos (dropdowns) — la sintaxis !dataValidation depende de la versión
  // SheetJS gratuita no soporta data validation completa, así que solo agregamos hojas
  // de referencia para que el usuario sepa qué valores son válidos.

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');

  // Hoja de ayuda con valores válidos
  const ayuda = [
    ['INSTRUCCIONES DE USO'],
    [''],
    ['1. Edita los productos en la hoja "Productos".'],
    ['2. Para AGREGAR un producto nuevo, agrega una fila al final y deja vacía la columna _id.'],
    ['3. Para ELIMINAR/OCULTAR un producto, borra esa fila completa (será marcado como no disponible al subir).'],
    ['4. Para MODIFICAR, edita las celdas. El _id NO debe cambiarse.'],
    [''],
    ['VALORES VÁLIDOS:'],
    [''],
    ['Marcas:'],
    ...MARCAS.map(m => ['  ' + m]),
    [''],
    ['Categorías:'],
    ...CATEGORIAS.map(c => ['  ' + c]),
    [''],
    ['Disponible / Destacado / En oferta / Nuevo:'],
    ['  Sí | No (también acepta: TRUE/FALSE, 1/0, x/vacío)'],
    [''],
    ['REGLAS DE PRECIO:'],
    ['  - Si llenas "Costo USD" → el precio se calcula automático con la fórmula.'],
    ['  - Si "Costo USD" está vacío pero "Precio manual" tiene valor → se usa ese precio fijo.'],
    ['  - Si ambos están vacíos → producto sin precio (aparece como "Consultar precio").'],
  ];
  const wsAyuda = XLSX.utils.aoa_to_sheet(ayuda);
  wsAyuda['!cols'] = [{ wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsAyuda, 'Instrucciones');

  return wb;
}

/**
 * Descarga el workbook como archivo .xlsx en el browser.
 */
export function descargarWorkbook(wb, filename = 'catalogo-nuovocell.xlsx') {
  const XLSX = window.XLSX;
  XLSX.writeFile(wb, filename);
}

// ============== PARSER ==============

/**
 * Parsea un Excel subido por el usuario y devuelve filas estructuradas.
 * No valida contra Sanity aún — eso lo hace `analizarCambios`.
 *
 * @returns {Object} { rows, headers, errores }
 */
export function parseExcelCatalogo(wb) {
  const XLSX = window.XLSX;
  if (!XLSX) throw new Error('SheetJS no cargado');

  // Buscar la hoja "Productos" o tomar la primera
  const sheetName = wb.SheetNames.includes('Productos') ? 'Productos' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error('No se encontró ninguna hoja válida en el Excel');

  // Convertir a array of arrays (preservando vacíos)
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });

  if (aoa.length < 2) {
    throw new Error('El Excel está vacío o no tiene encabezados');
  }

  // Detectar fila de encabezados — la primera fila con "_id" o "Nombre"
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(aoa.length, 5); i++) {
    const row = aoa[i].map(c => String(c || '').toLowerCase().trim());
    if (row.includes('_id') || row.some(c => c.startsWith('nombre'))) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = aoa[headerRowIdx].map(h => String(h || '').trim());

  // Mapear índices de columna por key
  const colIdx = {};
  for (const col of COLUMNAS) {
    // Match por header exacto, sin asterisco, sin tildes raros
    const idx = headers.findIndex(h => {
      const hNorm = String(h).replace(/\s*\*\s*$/, '').toLowerCase().trim();
      const cNorm = col.header.replace(/\s*\*\s*$/, '').toLowerCase().trim();
      return hNorm === cNorm;
    });
    if (idx !== -1) colIdx[col.key] = idx;
  }

  // Verificar que tenemos al menos las columnas críticas
  const errores = [];
  if (colIdx.nombre === undefined) errores.push('Falta columna "Nombre" en el Excel');
  if (colIdx.categoria === undefined) errores.push('Falta columna "Categoría" en el Excel');

  // Parsear filas (saltando header + posible fila de hints)
  const startRow = headerRowIdx + 1;

  const rows = [];
  for (let i = startRow; i < aoa.length; i++) {
    const raw = aoa[i];
    if (!raw || !raw.some(c => c !== null && c !== undefined && String(c).trim() !== '')) continue; // skip filas vacías

    // Verificar si esta fila es la de hints/descripciones (sin _id Y sin nombre)
    const idVal  = raw[colIdx._id];
    const nomVal = raw[colIdx.nombre];
    const sinId     = !idVal || String(idVal).trim() === '';
    const sinNombre = !nomVal || String(nomVal).trim() === '';
    if (sinId && sinNombre) continue; // hints o fila vacía con basura

    const r = {};
    for (const col of COLUMNAS) {
      const idx = colIdx[col.key];
      if (idx === undefined) continue;
      r[col.key] = normalizarValor(raw[idx], col);
    }
    r._rowIndex = i + 1; // para mensajes de error legibles
    rows.push(r);
  }

  return { rows, headers, colIdx, errores };
}

/**
 * Normaliza el valor de una celda según el tipo de columna.
 */
function normalizarValor(v, col) {
  if (v === null || v === undefined || v === '') return null;

  if (col.tipo === 'number') {
    const n = parseFloat(v);
    return isFinite(n) ? n : null;
  }

  if (col.tipo === 'bool') {
    if (v === true) return true;
    if (v === false) return false;
    const s = String(v).toLowerCase().trim();
    if (['sí', 'si', 'true', 's', 'yes', 'y', '1', 'x'].includes(s)) return true;
    if (['no', 'false', 'n', '0', ''].includes(s)) return false;
    return null;
  }

  return String(v).trim();
}

// ============== ANALIZADOR DE CAMBIOS ==============

/**
 * Compara las filas parseadas contra el catálogo actual de Sanity.
 * Devuelve qué se va a crear, modificar, ocultar (faltantes) y errores.
 */
export function analizarCambios(rowsExcel, productosSanity) {
  const sanityIdx = new Map();
  for (const p of productosSanity) {
    sanityIdx.set(p._id, p);
  }

  const idsEnExcel = new Set();
  const creates = [];
  const updates = [];
  const errores = [];

  for (const r of rowsExcel) {
    // Validaciones por fila
    if (!r.nombre || String(r.nombre).trim() === '') {
      errores.push({ fila: r._rowIndex, msg: 'Falta nombre' });
      continue;
    }
    if (!r.categoria || !CATEGORIAS.includes(r.categoria)) {
      errores.push({ fila: r._rowIndex, msg: `Categoría inválida: "${r.categoria}". Válidas: ${CATEGORIAS.join(', ')}` });
      continue;
    }
    if (r.marca && !MARCAS.includes(r.marca)) {
      errores.push({ fila: r._rowIndex, msg: `Marca inválida: "${r.marca}". Se ignorará.` });
      r.marca = null; // no-blocker, solo limpiar
    }

    // Slug: usar el del Excel o generar
    const slug = r.slug && String(r.slug).trim() ? slugify(r.slug) : generarSlug(r.nombre);
    if (!slug) {
      errores.push({ fila: r._rowIndex, msg: 'No se pudo generar slug del nombre' });
      continue;
    }

    // Precios
    const tieneCosto = r.costoUSD !== null && r.costoUSD !== undefined && r.costoUSD > 0;
    const tienePrecio = r.precio !== null && r.precio !== undefined && r.precio > 0;

    // ¿Existe en Sanity por _id?
    if (r._id && sanityIdx.has(r._id)) {
      idsEnExcel.add(r._id);
      const actual = sanityIdx.get(r._id);

      // Calcular diff
      const cambios = {};
      const sets = {};
      const unsets = [];

      if (r.nombre !== actual.nombre) { sets.nombre = r.nombre; cambios.nombre = true; }
      if (slug !== (actual.slug || '')) { sets.slug = { _type: 'slug', current: slug }; cambios.slug = true; }
      if ((r.marca || null) !== (actual.marca || null)) {
        if (r.marca) sets.marca = r.marca; else unsets.push('marca');
        cambios.marca = true;
      }
      if (r.categoria !== actual.categoria) { sets.categoria = r.categoria; cambios.categoria = true; }
      if ((r.descripcion || null) !== (actual.descripcion || null)) {
        if (r.descripcion) sets.descripcion = r.descripcion; else unsets.push('descripcion');
        cambios.descripcion = true;
      }

      // Lógica de precio: costo gana sobre precio manual
      if (tieneCosto) {
        if (round2(r.costoUSD) !== round2(actual.costoUSD)) { sets.costoUSD = round2(r.costoUSD); cambios.costoUSD = true; }
        // Si tenía precio manual, lo limpiamos (costo manda)
        if (actual.precio !== undefined && actual.precio !== null) { unsets.push('precio'); cambios.precio = true; }
      } else if (tienePrecio) {
        if (round2(r.precio) !== round2(actual.precio)) { sets.precio = round2(r.precio); cambios.precio = true; }
        if (actual.costoUSD !== undefined && actual.costoUSD !== null) { unsets.push('costoUSD'); cambios.costoUSD = true; }
      } else {
        // Ambos vacíos: limpiar los dos
        if (actual.costoUSD) { unsets.push('costoUSD'); cambios.costoUSD = true; }
        if (actual.precio)   { unsets.push('precio'); cambios.precio = true; }
      }

      // Precio anterior
      const newPa = r.precioAnterior || null;
      const oldPa = actual.precioAnterior || null;
      if (newPa !== oldPa) {
        if (newPa) sets.precioAnterior = round2(newPa); else unsets.push('precioAnterior');
        cambios.precioAnterior = true;
      }

      // Booleans
      for (const [k, defv] of [['disponible', true], ['destacado', false], ['esOferta', false], ['esNuevo', false]]) {
        const nuevo = r[k] === null ? defv : !!r[k];
        const viejo = actual[k] === undefined ? defv : !!actual[k];
        if (nuevo !== viejo) { sets[k] = nuevo; cambios[k] = true; }
      }

      // Imagen: solo si se da URL nueva
      if (r.imagenURL && String(r.imagenURL).trim()) {
        cambios.imagen = true; // marcamos para descargar y procesar después
      }

      if (Object.keys(cambios).length > 0) {
        updates.push({
          _id: r._id,
          nombreActual: actual.nombre,
          fila: r._rowIndex,
          sets,
          unsets,
          cambios,
          imagenURL: r.imagenURL || null,
        });
      }
    } else {
      // _id vacío o no existe → CREATE
      const doc = {
        _type: 'producto',
        nombre: r.nombre,
        slug: { _type: 'slug', current: slug },
        categoria: r.categoria,
      };
      if (r.marca)         doc.marca = r.marca;
      if (r.descripcion)   doc.descripcion = r.descripcion;
      if (tieneCosto)      doc.costoUSD = round2(r.costoUSD);
      else if (tienePrecio) doc.precio = round2(r.precio);
      if (r.precioAnterior) doc.precioAnterior = round2(r.precioAnterior);
      doc.disponible = r.disponible === null ? true : !!r.disponible;
      if (r.destacado) doc.destacado = true;
      if (r.esOferta)  doc.esOferta = true;
      if (r.esNuevo)   doc.esNuevo = true;

      creates.push({
        fila: r._rowIndex,
        doc,
        imagenURL: r.imagenURL || null,
      });
    }
  }

  // Faltantes: en Sanity pero no en el Excel
  const faltantes = [];
  for (const p of productosSanity) {
    if (!idsEnExcel.has(p._id) && p.disponible !== false) {
      // Solo añadir si está actualmente visible (no tiene sentido "ocultar" lo ya oculto)
      faltantes.push({ _id: p._id, nombre: p.nombre });
    }
  }

  return { creates, updates, faltantes, errores };
}

// ============== utils ==============

function round2(n) {
  if (n === null || n === undefined) return n;
  return Math.round(Number(n) * 100) / 100;
}

function slugify(s) {
  return String(s).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function productoToCell(p, col) {
  const v = p[col.key];
  if (col.tipo === 'bool') {
    if (v === true) return 'Sí';
    if (v === false) return 'No';
    return col.default ? 'Sí' : 'No';
  }
  if (col.key === 'imagenURL') return ''; // siempre vacío al exportar (no exportamos URLs)
  if (v === null || v === undefined) return '';
  return v;
}
