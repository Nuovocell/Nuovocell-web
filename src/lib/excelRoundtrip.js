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
const CATEGORIAS_VALIDAS = ['iphone', 'smartphones', 'laptops', 'accesorios', 'tablets', 'internet', 'usados', 'repuestos', 'filamentos'];

// Etiquetas visibles para el equipo
export const CATEGORIA_LABEL = {
  iphone:      'iPhone',
  smartphones: 'Smartphones (Android)',
  laptops:     'Laptops',
  accesorios:  'Accesorios',
  tablets:     'Tablets',
  internet:    'Internet Portátil',
  usados:      'Usados Certificados',
  repuestos:   'Repuestos',
  filamentos:  'Filamentos',
};

// Categorías que usan fórmula (PVP TIENDA × 1.14 × INTERNA/BCV)
const CATEGORIAS_CON_FORMULA = new Set(['iphone', 'laptops']);

// PVP TIENDA por defecto cuando creamos el Excel sin datos previos (hipotético)
const PVP_DEFAULT = 100;

export { CATEGORIAS_VALIDAS };

// ============== GENERAR ==============

/**
 * Genera el Excel.
 * @param {Array} productos - lista completa
 * @param {Object} opts - { categoria?: string, tasaInterna?: number, tasaBCV?: number }
 *   - categoria: filtrar productos de esa categoría (Excel por categoría)
 *   - tasaInterna, tasaBCV: para la fórmula del Excel (iphone, laptops). Si no vienen
 *     y la categoría usa fórmula, se ponen valores hipotéticos.
 */
export function generarExcelCatalogo(productos, opts = {}) {
  const XLSX = window.XLSX;
  if (!XLSX) throw new Error('SheetJS no cargado');

  const { categoria, tasaInterna, tasaBCV } = opts;
  const conFormula = categoria && CATEGORIAS_CON_FORMULA.has(categoria);

  // Tasas para la fórmula (con fallback hipotético)
  const interna = (tasaInterna && tasaInterna > 0) ? tasaInterna : 700;
  const bcv     = (tasaBCV && tasaBCV > 0) ? tasaBCV : 520.91;

  const lista = categoria
    ? productos.filter(p => p.categoria === categoria)
    : productos;

  // Definir columnas según el modo
  // SIEMPRE incluimos PVP TIENDA editable; las que tienen fórmula además llevan INTERNA y BCV
  const cols = [
    { key: '_id',         header: 'ID (no editar)', width: 22 },
    { key: 'nombre',      header: 'Nombre',         width: 42 },
  ];
  if (!categoria) {
    cols.push({ key: 'categoria', header: 'Categoría', width: 22 });
  }
  cols.push(
    { key: 'pvpTienda',   header: 'PVP TIENDA',     width: 12 },  // NUEVA columna E
    { key: 'precio',      header: 'Precio (USD)',   width: 14 },  // calculado o manual
    { key: 'disponible',  header: 'Disponible',     width: 12 },
  );
  if (conFormula) {
    cols.push(
      { key: 'interna', header: 'INTERNA', width: 10 },
      { key: 'bcv',     header: 'BCV',     width: 10 },
    );
  }

  const headers = cols.map(c => c.header);

  // Detectar índices de columna (para fórmulas referenciando otras columnas por letra)
  const pvpColIdx    = cols.findIndex(c => c.key === 'pvpTienda');
  const precioColIdx = cols.findIndex(c => c.key === 'precio');
  const internaColIdx = cols.findIndex(c => c.key === 'interna');
  const bcvColIdx     = cols.findIndex(c => c.key === 'bcv');

  // Función para convertir índice 0-based a letra de columna Excel
  const colLetter = (i) => String.fromCharCode(65 + i);

  // Construir filas (datos)
  const dataRows = lista.map((p, i) => {
    const fila = 2 + i; // primera fila de datos en Excel
    const pvpLetter     = colLetter(pvpColIdx);
    const precioLetter  = colLetter(precioColIdx);
    const internaLetter = internaColIdx >= 0 ? colLetter(internaColIdx) : null;
    const bcvLetter     = bcvColIdx >= 0 ? colLetter(bcvColIdx) : null;

    // PVP TIENDA: tomar del producto si existe, si no usar PVP_DEFAULT
    const pvpValor = (p.pvpTienda != null && p.pvpTienda > 0)
      ? p.pvpTienda
      : (p.precio && conFormula
          ? Math.round(p.precio * bcv / interna / 1.14)  // si ya hay precio, intentar derivar PVP
          : PVP_DEFAULT);

    const row = cols.map(c => {
      if (c.key === 'precio') {
        if (conFormula) {
          // Fórmula referenciando columnas dinámicas
          // =ROUND(({pvp}{fila} * 1.14) * {interna}$2 / {bcv}$2, 0)
          return {
            t: 'n',
            f: `ROUND((${pvpLetter}${fila}*1.14)*$${internaLetter}$2/$${bcvLetter}$2, 0)`,
          };
        }
        // Sin fórmula: valor manual del producto, o vacío
        return p.precio != null ? p.precio : '';
      }
      if (c.key === 'pvpTienda') return pvpValor;
      if (c.key === 'interna')   return i === 0 ? interna : '';
      if (c.key === 'bcv')       return i === 0 ? bcv : '';
      return productoToCell(p, c);
    });

    return row;
  });

  // Construir hoja
  const aoa = [headers, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = cols.map(c => ({ wch: c.width }));
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');

  // Pestaña de instrucciones
  const tituloAyuda = categoria
    ? `INSTRUCCIONES — ${CATEGORIA_LABEL[categoria] || categoria}`
    : 'INSTRUCCIONES — Catálogo completo Nuovocell';

  const ayuda = [
    [tituloAyuda],
    [''],
    ['CÓMO EDITAR:'],
    ['  1. NO modifiques la columna "ID (no editar)".'],
    ['  2. Para AGREGAR un producto: agrega fila al final, deja el ID vacío.'],
    ['  3. Para OCULTAR un producto: borra la fila, o pon "No" en Disponible.'],
    ['  4. Para MODIFICAR: edita Nombre, PVP TIENDA, Precio o Disponible.'],
    [''],
  ];

  if (conFormula) {
    ayuda.push(
      ['CÓMO FUNCIONA EL PRECIO EN ESTE EXCEL:'],
      ['  - "PVP TIENDA" es el precio físico de la tienda en USD.'],
      ['  - "Precio (USD)" se calcula automáticamente con la fórmula: PVP × 1.14 × INTERNA / BCV.'],
      ['  - Para cambiar el precio web, modifica el "PVP TIENDA" y el Excel recalcula solo.'],
      ['  - Las tasas INTERNA y BCV vienen del sistema (admin de Nuovocell).'],
      [''],
    );
  } else {
    ayuda.push(
      ['CÓMO FUNCIONA EL PRECIO EN ESTE EXCEL:'],
      ['  - "PVP TIENDA" es solo informativo (precio físico de la tienda).'],
      ['  - "Precio (USD)" se escribe a mano — es el precio que se mostrará en la web.'],
      [''],
    );
  }

  if (categoria) {
    ayuda.push(
      [`Este Excel contiene SOLO productos de la categoría: ${CATEGORIA_LABEL[categoria] || categoria}`],
      ['Los productos nuevos se crean en esta categoría automáticamente.'],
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
    ['Si te equivocas, los productos solo se ocultan (no se borran). El equipo web puede añadir imágenes en Sanity después.'],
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

  // IMPORTANTE: usar raw:false hace que SheetJS evalúe fórmulas y devuelva el resultado
  // En realidad SheetJS solo lee la propiedad .v (cached value) que Excel guardó al cerrar.
  // Si el equipo cierra el Excel sin guardar después de editar, la fórmula no tiene cached value.
  // Para esos casos hacemos fallback evaluando la fórmula nosotros.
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

  // Mapear columnas conocidas por nombre
  const colMap = {
    _id:        ['id', 'id no editar'],
    nombre:     ['nombre'],
    categoria:  ['categoria', 'categoría'],
    pvpTienda:  ['pvp tienda', 'pvptienda', 'pvp'],
    precio:     ['precio', 'precio usd', 'precio (usd)'],
    disponible: ['disponible'],
    interna:    ['interna'],
    bcv:        ['bcv'],
  };

  const colIdx = {};
  for (const [key, aliases] of Object.entries(colMap)) {
    const idx = headers.findIndex(h => {
      const n = normalizeHeader(h);
      return aliases.some(a => normalizeHeader(a) === n);
    });
    if (idx !== -1) colIdx[key] = idx;
  }

  // Determinar modo (completo si tiene categoría, sino por categoría)
  const tieneCategoria = colIdx.categoria !== undefined;
  const modo = tieneCategoria ? 'completo' : 'categoria';

  const errores = [];
  if (colIdx.nombre === undefined) errores.push('Falta columna "Nombre" en el Excel');

  // Leer INTERNA y BCV del Excel (fila 2) si están — los usamos para fallback de fórmula
  let internaExcel = null, bcvExcel = null;
  if (colIdx.interna !== undefined && aoa[headerRowIdx + 1]) {
    const v = aoa[headerRowIdx + 1][colIdx.interna];
    if (typeof v === 'number' && v > 0) internaExcel = v;
  }
  if (colIdx.bcv !== undefined && aoa[headerRowIdx + 1]) {
    const v = aoa[headerRowIdx + 1][colIdx.bcv];
    if (typeof v === 'number' && v > 0) bcvExcel = v;
  }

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
    r._id        = colIdx._id        !== undefined ? normalizarValor(raw[colIdx._id], { tipo: 'text' }) : null;
    r.nombre     = colIdx.nombre     !== undefined ? normalizarValor(raw[colIdx.nombre], { tipo: 'text' }) : null;
    r.categoria  = colIdx.categoria  !== undefined ? normalizarValor(raw[colIdx.categoria], { tipo: 'text' }) : null;
    r.pvpTienda  = colIdx.pvpTienda  !== undefined ? normalizarValor(raw[colIdx.pvpTienda], { tipo: 'number' }) : null;
    r.precio     = colIdx.precio     !== undefined ? normalizarValor(raw[colIdx.precio], { tipo: 'number' }) : null;
    r.disponible = colIdx.disponible !== undefined ? normalizarValor(raw[colIdx.disponible], { tipo: 'bool' }) : null;

    // FALLBACK: si el precio viene null pero hay fórmula activa (PVP + INTERNA + BCV)
    // calculamos nosotros el precio (caso: Excel editado sin reabrir antes de subir)
    if ((r.precio == null || r.precio === 0) && r.pvpTienda && internaExcel && bcvExcel) {
      r.precio = Math.round((r.pvpTienda * 1.14) * internaExcel / bcvExcel);
    }

    r._rowIndex = i + 1;
    rows.push(r);
  }

  return { rows, headers, colIdx, errores, modo, internaExcel, bcvExcel };
}

function normalizeHeader(s) {
  return String(s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[*()_\-\s]/g, '')
    .trim();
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

      // PVP TIENDA: guardamos para que se preserve entre downloads
      if (r.pvpTienda != null && r.pvpTienda > 0) {
        if (round2(r.pvpTienda) !== round2(actual.pvpTienda)) {
          sets.pvpTienda = round2(r.pvpTienda);
          cambios.pvpTienda = true;
        }
      }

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
      if (r.pvpTienda != null && r.pvpTienda > 0) doc.pvpTienda = round2(r.pvpTienda);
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
  if (col.key === 'disponible' || col.tipo === 'bool') {
    const v = p[col.key];
    if (v === true) return 'Sí';
    if (v === false) return 'No';
    return col.default !== false ? 'Sí' : 'No';
  }
  if (col.key === 'precio') {
    // Si tiene precio manual lo mostramos. Si no, dejamos vacío.
    return p.precio != null ? p.precio : '';
  }
  const v = p[col.key];
  if (v === null || v === undefined) return '';
  return v;
}
