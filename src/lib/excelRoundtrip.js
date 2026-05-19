/**
 * Excel Round-Trip Nuovocell — SIMPLE
 * Columnas: ID (no editar), Nombre, Categoría, Precio, Disponible
 *
 * - Precio manual (no fórmula)
 * - Categoría obligatoria con dropdown
 * - Productos faltantes en el Excel → se ocultan (no se borran)
 * - Si el equipo cambia los IDs a 1,2,3... el sistema detecta el error y aborta
 */

import { generarSlug, inferirMarca } from './excelParser';

const MARCAS_VALIDAS = ['Apple', 'Samsung', 'Xiaomi / Redmi', 'Honor', 'Infinix', 'Tecno', 'Itel', 'Huawei', 'Dell', 'HP', 'Lenovo', 'Otro'];
const CATEGORIAS_VALIDAS = ['smartphones', 'laptops', 'accesorios', 'tablets', 'internet', 'usados', 'repuestos', 'filamentos'];

// Etiquetas visibles para el equipo
export const CATEGORIA_LABEL = {
  smartphones: 'Smartphones',
  laptops:     'Laptops',
  accesorios:  'Accesorios',
  tablets:     'Tablets',
  internet:    'Internet Portátil',
  usados:      'Usados Certificados',
  repuestos:   'Repuestos',
  filamentos:  'Filamentos',
};

export { CATEGORIAS_VALIDAS };

// Columnas para Excel COMPLETO (5 columnas incluye categoría)
export const COLUMNAS_COMPLETO = [
  { key: '_id',        header: 'ID (no editar)', width: 22, readonly: true },
  { key: 'nombre',     header: 'Nombre',         width: 42, required: true },
  { key: 'categoria',  header: 'Categoría',      width: 18, required: true, dropdown: CATEGORIAS_VALIDAS },
  { key: 'precio',     header: 'Precio (USD)',   width: 14, tipo: 'number' },
  { key: 'disponible', header: 'Disponible',     width: 12, tipo: 'bool', default: true },
];

// Columnas para Excel POR CATEGORÍA (4 columnas, sin categoría)
export const COLUMNAS_CATEGORIA = [
  { key: '_id',        header: 'ID (no editar)', width: 22, readonly: true },
  { key: 'nombre',     header: 'Nombre',         width: 42, required: true },
  { key: 'precio',     header: 'Precio (USD)',   width: 14, tipo: 'number' },
  { key: 'disponible', header: 'Disponible',     width: 12, tipo: 'bool', default: true },
];

// Compat: lo que se exportaba antes
export const COLUMNAS = COLUMNAS_COMPLETO;

// ============== GENERAR ==============

/**
 * Genera el Excel.
 * @param {Array} productos - lista completa
 * @param {Object} opts - { categoria?: string }
 *   Si categoria viene, filtra productos de esa categoría y omite la columna Categoría.
 */
export function generarExcelCatalogo(productos, opts = {}) {
  const XLSX = window.XLSX;
  if (!XLSX) throw new Error('SheetJS no cargado');

  const { categoria } = opts;
  const cols = categoria ? COLUMNAS_CATEGORIA : COLUMNAS_COMPLETO;
  const lista = categoria
    ? productos.filter(p => p.categoria === categoria)
    : productos;

  const headers = cols.map(c => c.header);
  const rows = lista.map(p => cols.map(c => productoToCell(p, c)));

  const aoa = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = cols.map(c => ({ wch: c.width }));
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');

  // Pestaña con instrucciones
  const tituloAyuda = categoria
    ? `INSTRUCCIONES — ${CATEGORIA_LABEL[categoria] || categoria}`
    : 'INSTRUCCIONES — Catálogo completo Nuovocell';

  const ayuda = [
    [tituloAyuda],
    [''],
    ['CÓMO EDITAR:'],
    ['  1. NO modifiques la columna "ID (no editar)". Esos códigos identifican cada producto.'],
    ['  2. Para AGREGAR un producto: agrega una fila al final, deja el ID vacío.'],
    ['  3. Para OCULTAR un producto: borra la fila completa, o cambia "Disponible" a "No".'],
    ['  4. Para MODIFICAR: edita Nombre, Precio o Disponible.'],
    [''],
  ];

  if (categoria) {
    ayuda.push(
      [`Este Excel contiene SOLO productos de la categoría: ${CATEGORIA_LABEL[categoria] || categoria}`],
      ['Los productos nuevos que agregues quedan automáticamente en esta categoría.'],
      ['Si quieres editar otras categorías, descarga el Excel correspondiente.'],
      [''],
    );
  } else {
    ayuda.push(
      ['CATEGORÍAS VÁLIDAS (escribir exacto):'],
      ...CATEGORIAS_VALIDAS.map(c => ['  ' + c]),
      [''],
    );
  }

  ayuda.push(
    ['DISPONIBLE:  Sí = aparece en la web  |  No = oculto'],
    [''],
    ['PRECIO: solo el número en USD. Ejemplos válidos: 199.99, 199,99, $199, 1.234,56'],
    [''],
    ['IMPORTANTE: si te equivocas no se borra nada, solo se oculta. El equipo web puede añadir imágenes en Sanity después.'],
  );

  const wsAyuda = XLSX.utils.aoa_to_sheet(ayuda);
  wsAyuda['!cols'] = [{ wch: 90 }];
  XLSX.utils.book_append_sheet(wb, wsAyuda, 'Instrucciones');

  return wb;
}

export function descargarWorkbook(wb, filename = 'catalogo-nuovocell.xlsx') {
  window.XLSX.writeFile(wb, filename);
}

// ============== PARSER ==============

export function parseExcelCatalogo(wb) {
  const XLSX = window.XLSX;
  if (!XLSX) throw new Error('SheetJS no cargado');

  const sheetName = wb.SheetNames.includes('Productos') ? 'Productos' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error('No se encontró ninguna hoja válida en el Excel');

  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
  if (aoa.length < 1) throw new Error('El Excel está vacío');

  // Detectar fila de encabezados
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(aoa.length, 5); i++) {
    const row = (aoa[i] || []).map(c => String(c || '').toLowerCase().trim());
    if (row.some(c => c.startsWith('id')) || row.some(c => c.startsWith('nombre'))) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = aoa[headerRowIdx].map(h => String(h || '').trim());

  // Determinar formato: completo (con categoría) o por categoría (sin)
  const tieneCategoria = headers.some(h => matchHeader(h, 'Categoría'));
  const cols = tieneCategoria ? COLUMNAS_COMPLETO : COLUMNAS_CATEGORIA;
  const modo = tieneCategoria ? 'completo' : 'categoria';

  const colIdx = {};
  for (const col of cols) {
    const idx = headers.findIndex(h => matchHeader(h, col.header));
    if (idx !== -1) colIdx[col.key] = idx;
  }

  const errores = [];
  if (colIdx.nombre === undefined) errores.push('Falta columna "Nombre" en el Excel');

  const rows = [];
  for (let i = headerRowIdx + 1; i < aoa.length; i++) {
    const raw = aoa[i];
    if (!raw || !raw.some(c => c !== null && c !== undefined && String(c).trim() !== '')) continue;

    const idVal  = colIdx._id    !== undefined ? raw[colIdx._id]    : null;
    const nomVal = colIdx.nombre !== undefined ? raw[colIdx.nombre] : null;
    const sinId     = !idVal  || String(idVal).trim() === '';
    const sinNombre = !nomVal || String(nomVal).trim() === '';
    if (sinId && sinNombre) continue;

    const r = {};
    for (const col of cols) {
      const idx = colIdx[col.key];
      if (idx === undefined) continue;
      r[col.key] = normalizarValor(raw[idx], col);
    }
    r._rowIndex = i + 1;
    rows.push(r);
  }

  return { rows, headers, colIdx, errores, modo };
}

function matchHeader(actual, esperado) {
  const norm = s => String(s).replace(/[\s*()]/g, '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const a = norm(actual);
  const e = norm(esperado);
  return a === e || a.startsWith(e) || e.startsWith(a);
}

function normalizarValor(v, col) {
  if (v === null || v === undefined || v === '') return null;

  if (col.tipo === 'number') return parseNumeroFlexible(v);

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

/**
 * Parsea números flexible: 1234.56, 1234,56, "$ 1.234,56", "1,234.56", "$199"
 */
export function parseNumeroFlexible(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;

  let s = String(v).trim();
  if (!s) return null;
  s = s.replace(/[$\s]/g, '').replace(/usd/gi, '');
  if (!s) return null;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    // El último separador decide cuál es decimal
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');  // formato venezolano
    } else {
      s = s.replace(/,/g, '');  // formato US
    }
  } else if (hasComma) {
    const partes = s.split(',');
    if (partes.length === 2 && partes[1].length === 2) {
      s = partes[0] + '.' + partes[1];  // coma decimal
    } else {
      s = s.replace(/,/g, '');  // coma miles
    }
  }

  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}

// ============== ANALIZAR ==============

/**
 * Analiza diferencias entre Excel y catálogo Sanity.
 * @param {Array} rowsExcel
 * @param {Array} productosSanity
 * @param {Object} opts
 *   - categoria: si viene, modo categoría. Productos faltantes solo dentro de esa cat.
 */
export function analizarCambios(rowsExcel, productosSanity, opts = {}) {
  const { categoria } = opts;

  const sanityIdx = new Map();
  for (const p of productosSanity) sanityIdx.set(p._id, p);

  const idsEnExcel = new Set();
  const creates = [];
  const updates = [];
  const errores = [];

  // SAFEGUARD: si todos los IDs fueron cambiados a números secuenciales
  const idsExcel = rowsExcel.map(r => r._id).filter(Boolean);
  const matcheanAlgo = idsExcel.some(id => sanityIdx.has(String(id)));
  const todosSecuenciales = idsExcel.length > 5 && idsExcel.every(id => /^\d{1,5}$/.test(String(id).trim()));
  if (idsExcel.length > 0 && !matcheanAlgo && todosSecuenciales) {
    errores.push({
      fila: 0,
      msg: 'Los IDs del Excel fueron cambiados a números (1, 2, 3...). NO modifiques esa columna. Vuelve a descargar el Excel y edita sin tocar los IDs.'
    });
    return { creates: [], updates: [], faltantes: [], errores };
  }

  for (const r of rowsExcel) {
    if (!r.nombre || String(r.nombre).trim() === '') {
      errores.push({ fila: r._rowIndex, msg: 'Falta nombre' });
      continue;
    }

    // Categoría: viene del Excel (modo completo) o fijada por opts (modo categoría)
    let cat;
    if (categoria) {
      cat = categoria; // modo categoría: viene fija
    } else {
      if (!r.categoria) {
        errores.push({ fila: r._rowIndex, msg: `Falta categoría en "${r.nombre}"` });
        continue;
      }
      cat = String(r.categoria).trim().toLowerCase();
      if (!CATEGORIAS_VALIDAS.includes(cat)) {
        errores.push({ fila: r._rowIndex, msg: `Categoría inválida "${r.categoria}" en "${r.nombre}". Válidas: ${CATEGORIAS_VALIDAS.join(', ')}` });
        continue;
      }
    }
    r.categoria = cat;

    const precio = r.precio;
    const tienePrecio = precio !== null && precio !== undefined && precio > 0;

    if (r._id && sanityIdx.has(String(r._id))) {
      // UPDATE
      const id = String(r._id);
      idsEnExcel.add(id);
      const actual = sanityIdx.get(id);

      // SAFEGUARD modo categoría: el ID debe pertenecer a la categoría del Excel
      if (categoria && actual.categoria !== categoria) {
        errores.push({
          fila: r._rowIndex,
          msg: `"${actual.nombre}" no es de la categoría ${CATEGORIA_LABEL[categoria] || categoria}. No se puede mover desde aquí.`
        });
        continue;
      }

      const sets = {};
      const unsets = [];
      const cambios = {};

      if (r.nombre !== actual.nombre) { sets.nombre = r.nombre; cambios.nombre = true; }
      if (cat !== actual.categoria)   { sets.categoria = cat; cambios.categoria = true; }

      if (tienePrecio) {
        if (round2(precio) !== round2(actual.precio)) {
          sets.precio = round2(precio);
          cambios.precio = true;
        }
      } else if (actual.precio) {
        unsets.push('precio');
        cambios.precio = true;
      }

      const nuevoDisp  = r.disponible === null ? true : !!r.disponible;
      const actualDisp = actual.disponible === undefined ? true : !!actual.disponible;
      if (nuevoDisp !== actualDisp) {
        sets.disponible = nuevoDisp;
        cambios.disponible = true;
      }

      if (Object.keys(cambios).length > 0) {
        updates.push({
          _id: id,
          nombreActual: actual.nombre,
          fila: r._rowIndex,
          sets, unsets, cambios,
        });
      }
    } else {
      // CREATE
      const slug = generarSlug(r.nombre);
      if (!slug) {
        errores.push({ fila: r._rowIndex, msg: `No se pudo generar slug para "${r.nombre}"` });
        continue;
      }
      const marca = inferirMarca(r.nombre);

      const doc = {
        _type: 'producto',
        nombre: r.nombre,
        slug: { _type: 'slug', current: slug },
        categoria: cat,
      };
      if (marca && MARCAS_VALIDAS.includes(marca)) doc.marca = marca;
      if (tienePrecio) doc.precio = round2(precio);
      doc.disponible = r.disponible === null ? true : !!r.disponible;

      creates.push({ fila: r._rowIndex, doc });
    }
  }

  // FALTANTES: en modo categoría, solo productos de esa categoría
  const faltantes = [];
  const universoFaltantes = categoria
    ? productosSanity.filter(p => p.categoria === categoria)
    : productosSanity;
  for (const p of universoFaltantes) {
    if (!idsEnExcel.has(p._id) && p.disponible !== false) {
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

function productoToCell(p, col) {
  if (col.tipo === 'bool') {
    const v = p[col.key];
    if (v === true) return 'Sí';
    if (v === false) return 'No';
    return col.default ? 'Sí' : 'No';
  }
  if (col.key === 'precio') {
    // Si tiene precio manual lo mostramos. Si no, dejamos vacío.
    return p.precio != null ? p.precio : '';
  }
  const v = p[col.key];
  if (v === null || v === undefined) return '';
  return v;
}
