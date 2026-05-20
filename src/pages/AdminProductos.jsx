import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { client, queries } from '../lib/sanity';
import {
  generarExcelCatalogo, descargarWorkbook,
  parseExcelCatalogo, analizarCambios,
  CATEGORIA_LABEL, CATEGORIAS_VALIDAS,
} from '../lib/excelRoundtrip';
import './AdminTasa.css';

const SHEETJS_CDN = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
const CONFIG_QUERY = '*[_id=="configuracion-principal"][0]{tasaCambio,tasaInterna}';

export default function AdminProductos() {
  const [sheetReady, setSheetReady] = useState(!!window.XLSX);
  const [productos, setProductos] = useState(null);
  const [tasas, setTasas] = useState({ interna: null, bcv: null });
  const [error, setError] = useState(null);

  const [stage, setStage] = useState('idle');
  const [analisis, setAnalisis] = useState(null);
  const [warningOcultar, setWarningOcultar] = useState(false);
  const [contexto, setContexto] = useState(null); // { categoria: string | null }
  const [password, setPassword] = useState('');
  const [applyMsg, setApplyMsg] = useState(null);

  useEffect(() => {
    if (window.XLSX) { setSheetReady(true); return; }
    const script = document.createElement('script');
    script.src = SHEETJS_CDN;
    script.onload = () => setSheetReady(true);
    script.onerror = () => setError('No se pudo cargar la librería de Excel');
    document.body.appendChild(script);
    return () => { document.body.removeChild(script); };
  }, []);

  useEffect(() => {
    client.fetch(queries.allProducts).then(setProductos).catch(err => {
      setError('Error cargando catálogo: ' + err.message);
    });
    client.fetch(CONFIG_QUERY).then(d => {
      setTasas({ interna: d?.tasaInterna || null, bcv: d?.tasaCambio || null });
    }).catch(() => { /* no crítico */ });
  }, []);

  const handleDescargar = (categoria = null) => {
    if (!productos || !sheetReady) return;
    try {
      const opts = { tasaInterna: tasas.interna, tasaBCV: tasas.bcv };
      if (categoria) opts.categoria = categoria;
      const wb = generarExcelCatalogo(productos, opts);
      const fecha = new Date().toISOString().slice(0, 10);
      const sufijo = categoria ? `-${categoria}` : '';
      descargarWorkbook(wb, `catalogo-nuovocell${sufijo}-${fecha}.xlsx`);
    } catch (e) {
      setError('Error generando Excel: ' + e.message);
    }
  };

  const handleFile = useCallback(async (file, categoria = null) => {
    if (!file) return;
    if (!window.XLSX) { setError('Librería de Excel no lista'); return; }
    if (!productos) { setError('Catálogo aún cargando, espera unos segundos'); return; }
    setError(null);
    setStage('parsing');
    setContexto({ categoria });

    try {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const p = parseExcelCatalogo(wb);
      if (p.errores.length > 0) {
        setError(p.errores.join('. '));
        setStage('idle');
        return;
      }

      // Validar coherencia: si pedimos subida por categoría pero el Excel parece ser completo,
      // o viceversa, avisar
      if (categoria && p.modo === 'completo') {
        setError(`Subiste un Excel completo en el panel de ${CATEGORIA_LABEL[categoria] || categoria}. Por seguridad, descarga el Excel correcto y vuelve a intentar — o usa el botón de "Catálogo completo".`);
        setStage('idle');
        return;
      }
      if (!categoria && p.modo === 'categoria') {
        setError('El Excel parece ser de una categoría específica (no tiene columna Categoría). Por favor súbelo al panel correspondiente.');
        setStage('idle');
        return;
      }

      const a = analizarCambios(p.rows, productos, categoria ? { categoria } : {});
      setAnalisis(a);

      // Safeguard ocultar: si va a ocultar más de la mitad del universo relevante
      const universo = categoria
        ? productos.filter(x => x.categoria === categoria && x.disponible !== false)
        : productos.filter(x => x.disponible !== false);
      const ratio = a.faltantes.length / Math.max(universo.length, 1);
      setWarningOcultar(ratio >= 0.5);

      setStage('preview');
    } catch (e) {
      setError('Error parseando Excel: ' + e.message);
      setStage('idle');
    }
  }, [productos]);

  const onDrop = (categoria) => (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file, categoria);
  };
  const onPickFile = (categoria) => (e) => {
    const file = e.target.files[0];
    if (file) handleFile(file, categoria);
  };

  const handleApply = async () => {
    if (!password) { setApplyMsg({ type: 'error', text: 'Ingresa la contraseña' }); return; }
    if (!analisis) return;
    setStage('applying');
    setApplyMsg(null);

    const payload = {
      password,
      updatesFull: analisis.updates.map(u => ({ _id: u._id, sets: u.sets, unsets: u.unsets })),
      createsFull: analisis.creates.map(c => ({ doc: c.doc })),
      hideIds: analisis.faltantes.map(f => f._id),
    };

    try {
      const res = await fetch('/api/admin/apply-costos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        const parts = [];
        if (data.updated) parts.push(`${data.updated} actualizados`);
        if (data.created) parts.push(`${data.created} creados`);
        if (data.hidden)  parts.push(`${data.hidden} ocultados`);
        setApplyMsg({ type: 'success', text: parts.join(' · ') || 'Cambios aplicados' });
        setPassword('');
        setStage('done');
      } else {
        setApplyMsg({ type: 'error', text: data.error || 'Error al aplicar' });
        setStage('preview');
      }
    } catch (e) {
      setApplyMsg({ type: 'error', text: 'Error de red: ' + e.message });
      setStage('preview');
    }
  };

  const handleReset = () => {
    setStage('idle');
    setAnalisis(null);
    setWarningOcultar(false);
    setContexto(null);
    setApplyMsg(null);
  };

  // Conteo por categoría (para mostrar en cada card)
  const conteoPorCat = {};
  if (productos) {
    for (const p of productos) {
      conteoPorCat[p.categoria] = (conteoPorCat[p.categoria] || 0) + 1;
    }
  }

  // ============ RENDER ============

  return (
    <div className="admin-tasa">
      <div className="admin-tasa__card" style={{ maxWidth: 960 }}>
        <div className="admin-tasa__logo">
          <img src="/logos/nuovocell-logo.png" alt="Nuovocell" />
        </div>
        <h1 className="admin-tasa__title">Catálogo de productos</h1>
        <p style={{ textAlign: 'center', fontSize: 13, color: '#666', marginBottom: 20 }}>
          <Link to="/admin/tasa">Tasa BCV</Link> · Catálogo
        </p>

        {error && <div className="admin-tasa__msg admin-tasa__msg--error">{error}</div>}

        {stage === 'idle' && (
          <>
            <div style={{ background: '#F7F9FB', borderRadius: 8, padding: 16, marginBottom: 20, fontSize: 13, lineHeight: 1.5, color: '#444' }}>
              <strong style={{ color: '#222' }}>Cómo funciona:</strong> descarga el Excel, edítalo en tu computadora, súbelo de vuelta. Puedes trabajar con todo el catálogo o solo con una categoría a la vez.
            </div>

            {/* Catálogo completo */}
            <SeccionCatalogo titulo="Catálogo completo">
              <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <button onClick={() => handleDescargar(null)} disabled={!productos || !sheetReady}
                  style={btnDescargarStyle}>
                  📥 Descargar todo
                  <span style={subBtnTxt}>{productos ? `${productos.length} productos` : '...'}</span>
                </button>
                <DropZone onDrop={onDrop(null)} onPickFile={onPickFile(null)} id="dz-all" />
              </div>
            </SeccionCatalogo>

            {/* Por categoría */}
            <div style={{ marginTop: 16, marginBottom: 8, fontSize: 13, color: '#666' }}>
              <strong style={{ color: '#222' }}>O por categoría:</strong>
            </div>

            {CATEGORIAS_VALIDAS.map(cat => {
              const n = conteoPorCat[cat] || 0;
              return (
                <SeccionCatalogo key={cat} titulo={CATEGORIA_LABEL[cat]} compacto>
                  <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                    <button onClick={() => handleDescargar(cat)} disabled={!productos || !sheetReady || n === 0}
                      style={btnDescargarStyle}>
                      📥 Descargar
                      <span style={subBtnTxt}>{n} {n === 1 ? 'producto' : 'productos'}</span>
                    </button>
                    <DropZone onDrop={onDrop(cat)} onPickFile={onPickFile(cat)} id={`dz-${cat}`} />
                  </div>
                </SeccionCatalogo>
              );
            })}

            {!sheetReady && <p style={hintStyle}>Cargando librería de Excel...</p>}
          </>
        )}

        {stage === 'parsing' && (
          <p style={{ textAlign: 'center', padding: '40px 0' }}>Procesando Excel...</p>
        )}

        {stage === 'preview' && analisis && (
          <>
            {/* Indicador de qué subida es */}
            <div style={{ background: '#E6F1FB', color: '#0C447C', padding: '8px 14px', borderRadius: 6, marginBottom: 16, fontSize: 13 }}>
              {contexto?.categoria
                ? <>Subida de categoría: <strong>{CATEGORIA_LABEL[contexto.categoria]}</strong></>
                : <>Subida del <strong>catálogo completo</strong></>}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginBottom: 20 }}>
              <Stat label="A actualizar" valor={analisis.updates.length} color="amber" />
              <Stat label="A crear"      valor={analisis.creates.length} color="green" />
              <Stat label="A ocultar"    valor={analisis.faltantes.length} color={warningOcultar ? 'red' : 'gray'} />
              <Stat label="Errores"      valor={analisis.errores.length} color={analisis.errores.length > 0 ? 'red' : 'gray'} />
            </div>

            {warningOcultar && (
              <div style={{
                background: '#FEEBE6', border: '1px solid #F4B4A1', color: '#882214',
                padding: 12, borderRadius: 6, marginBottom: 16, fontSize: 13
              }}>
                ⚠️ <strong>Atención:</strong> el Excel tiene menos de la mitad de productos respecto al total {contexto?.categoria ? `de ${CATEGORIA_LABEL[contexto.categoria]}` : ''}.
                Se van a ocultar <strong>{analisis.faltantes.length}</strong> productos. Revisa antes de aplicar.
              </div>
            )}

            {analisis.errores.length > 0 && (
              <Section title={`Errores (${analisis.errores.length})`} bad>
                <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
                  {analisis.errores.map((e, i) => (
                    <li key={i}>{e.fila > 0 ? `Fila ${e.fila}: ` : ''}{e.msg}</li>
                  ))}
                </ul>
              </Section>
            )}

            {analisis.updates.length > 0 && (
              <Section title={`Productos a actualizar (${analisis.updates.length})`}>
                <table style={tableStyle}>
                  <thead><tr>
                    <th style={tdLeft}>Producto</th>
                    <th style={tdLeft}>Cambios</th>
                    <th style={tdRight}>Precio nuevo</th>
                  </tr></thead>
                  <tbody>
                    {analisis.updates.slice(0, 50).map(u => (
                      <tr key={u._id}>
                        <td style={tdLeft}>{u.nombreActual}</td>
                        <td style={{ ...tdLeft, fontSize: 12, color: '#666' }}>{Object.keys(u.cambios).join(', ')}</td>
                        <td style={tdRight}>{u.sets.precio != null ? `$${u.sets.precio.toFixed(2)}` : '—'}</td>
                      </tr>
                    ))}
                    {analisis.updates.length > 50 && (
                      <tr><td colSpan={3} style={{ textAlign: 'center', color: '#888', fontSize: 12, padding: 8 }}>
                        ...y {analisis.updates.length - 50} más
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </Section>
            )}

            {analisis.creates.length > 0 && (
              <Section title={`Productos nuevos a crear (${analisis.creates.length})`}>
                <table style={tableStyle}>
                  <thead><tr>
                    <th style={tdLeft}>Nombre</th>
                    <th style={tdLeft}>Categoría</th>
                    <th style={tdRight}>Precio</th>
                  </tr></thead>
                  <tbody>
                    {analisis.creates.slice(0, 50).map((c, i) => (
                      <tr key={i}>
                        <td style={tdLeft}>{c.doc.nombre}</td>
                        <td style={{ ...tdLeft, fontSize: 12 }}>{CATEGORIA_LABEL[c.doc.categoria] || c.doc.categoria}</td>
                        <td style={tdRight}>{c.doc.precio != null ? `$${c.doc.precio.toFixed(2)}` : '—'}</td>
                      </tr>
                    ))}
                    {analisis.creates.length > 50 && (
                      <tr><td colSpan={3} style={{ textAlign: 'center', color: '#888', fontSize: 12, padding: 8 }}>
                        ...y {analisis.creates.length - 50} más
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </Section>
            )}

            {analisis.faltantes.length > 0 && (
              <Section title={`Productos que se ocultarán (${analisis.faltantes.length})`}>
                <p style={{ fontSize: 12, color: '#888', margin: '0 0 8px' }}>
                  Están en {contexto?.categoria ? `la categoría ${CATEGORIA_LABEL[contexto.categoria]}` : 'el catálogo'} pero no en el Excel. Quedarán ocultos (no se borran).
                </p>
                <div style={{ maxHeight: 180, overflowY: 'auto', fontSize: 13 }}>
                  {analisis.faltantes.map(f => (
                    <div key={f._id} style={{ padding: '2px 0', color: '#555' }}>• {f.nombre}</div>
                  ))}
                </div>
              </Section>
            )}

            <div style={{ marginTop: 20, padding: 16, background: '#f5f7fa', borderRadius: 8 }}>
              <div className="admin-tasa__group" style={{ marginBottom: 12 }}>
                <label>Contraseña para confirmar</label>
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Contraseña de administrador" />
              </div>
              {applyMsg && <div className={`admin-tasa__msg admin-tasa__msg--${applyMsg.type}`}>{applyMsg.text}</div>}
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={handleReset}
                  style={{ flex: 1, padding: '10px 20px', borderRadius: 6, border: '1px solid #ccd', background: 'white', cursor: 'pointer' }}>
                  Cancelar
                </button>
                <button onClick={handleApply} className="admin-tasa__btn" style={{ flex: 2 }}
                  disabled={analisis.updates.length + analisis.creates.length + analisis.faltantes.length === 0}>
                  Aplicar cambios
                </button>
              </div>
            </div>
          </>
        )}

        {stage === 'applying' && (
          <p style={{ textAlign: 'center', padding: '40px 0' }}>Aplicando cambios...</p>
        )}

        {stage === 'done' && (
          <div style={{ textAlign: 'center', padding: 20 }}>
            {applyMsg && <div className={`admin-tasa__msg admin-tasa__msg--${applyMsg.type}`}>{applyMsg.text}</div>}
            <p style={{ fontSize: 13, color: '#666', marginTop: 16 }}>
              Los cambios ya están en la web (puede tardar hasta 1 minuto en propagarse).
            </p>
            <button onClick={() => window.location.reload()} className="admin-tasa__btn" style={{ marginTop: 12 }}>
              Volver al inicio
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============== sub-componentes ==============

function SeccionCatalogo({ titulo, compacto, children }) {
  return (
    <div style={{
      border: '1px solid #e3e8ee', borderRadius: 8,
      padding: compacto ? '10px 14px' : 14, marginBottom: 8,
      background: 'white',
    }}>
      <div style={{ fontWeight: 500, fontSize: compacto ? 13 : 14 }}>{titulo}</div>
      {children}
    </div>
  );
}

function DropZone({ onDrop, onPickFile, id }) {
  return (
    <div
      onDragOver={e => e.preventDefault()}
      onDrop={onDrop}
      onClick={() => document.getElementById(id).click()}
      style={{
        flex: 1, border: '1px dashed #ccd', borderRadius: 6,
        padding: '8px 12px', cursor: 'pointer', background: '#fafbfc',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, color: '#666', textAlign: 'center', minHeight: 38,
      }}>
      📤 Subir archivo editado
      <input
        id={id} type="file" accept=".xlsx,.xls"
        onChange={onPickFile}
        style={{ display: 'none' }}
      />
    </div>
  );
}

function Stat({ label, valor, color }) {
  const palette = {
    green:  { bg: '#EAF3DE', fg: '#3B6D11' },
    amber:  { bg: '#FAEEDA', fg: '#854F0B' },
    red:    { bg: '#FEEBE6', fg: '#882214' },
    gray:   { bg: '#f5f7fa', fg: '#555' },
  };
  const { bg, fg } = palette[color] || palette.gray;
  return (
    <div style={{ background: bg, color: fg, padding: 12, borderRadius: 6, textAlign: 'center' }}>
      <div style={{ fontSize: 11, opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 500 }}>{valor}</div>
    </div>
  );
}

function Section({ title, children, bad }) {
  return (
    <div style={{
      marginTop: 16,
      border: '1px solid ' + (bad ? '#F4B4A1' : '#e3e8ee'),
      borderRadius: 8, padding: 14,
      background: bad ? '#FFFBFA' : 'white',
    }}>
      <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 500, color: bad ? '#882214' : '#222' }}>{title}</h3>
      {children}
    </div>
  );
}

// ============== estilos ==============

const tableStyle = { width: '100%', fontSize: 13, borderCollapse: 'collapse' };
const tdLeft = { textAlign: 'left', padding: '4px 6px' };
const tdRight = { textAlign: 'right', padding: '4px 6px' };
const hintStyle = { fontSize: 12, color: '#999', textAlign: 'center', marginTop: 12 };

const btnDescargarStyle = {
  flex: 1, padding: '10px 14px', borderRadius: 6,
  border: 'none', background: '#1a73e8', color: 'white',
  fontFamily: 'inherit', fontSize: 13, cursor: 'pointer', textAlign: 'center',
  display: 'flex', flexDirection: 'column', justifyContent: 'center',
};
const subBtnTxt = { display: 'block', fontSize: 11, opacity: 0.85, marginTop: 2, fontWeight: 'normal' };
