import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { client, queries } from '../lib/sanity';
import {
  generarExcelCatalogo, descargarWorkbook,
  parseExcelCatalogo, analizarCambios,
} from '../lib/excelRoundtrip';
import './AdminTasa.css';

const SHEETJS_CDN = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

export default function AdminProductos() {
  const [sheetReady, setSheetReady] = useState(!!window.XLSX);
  const [productos, setProductos] = useState(null);
  const [error, setError] = useState(null);

  const [stage, setStage] = useState('idle');
  const [analisis, setAnalisis] = useState(null);
  const [warningOcultar, setWarningOcultar] = useState(false);
  const [password, setPassword] = useState('');
  const [applyMsg, setApplyMsg] = useState(null);

  // SheetJS
  useEffect(() => {
    if (window.XLSX) { setSheetReady(true); return; }
    const script = document.createElement('script');
    script.src = SHEETJS_CDN;
    script.onload = () => setSheetReady(true);
    script.onerror = () => setError('No se pudo cargar la librería de Excel');
    document.body.appendChild(script);
    return () => { document.body.removeChild(script); };
  }, []);

  // Catálogo
  useEffect(() => {
    client.fetch(queries.allProducts).then(setProductos).catch(err => {
      setError('Error cargando catálogo: ' + err.message);
    });
  }, []);

  const handleDescargar = () => {
    if (!productos || !sheetReady) return;
    try {
      const wb = generarExcelCatalogo(productos);
      const fecha = new Date().toISOString().slice(0, 10);
      descargarWorkbook(wb, `catalogo-nuovocell-${fecha}.xlsx`);
    } catch (e) {
      setError('Error generando Excel: ' + e.message);
    }
  };

  const handleFile = useCallback(async (file) => {
    if (!file) return;
    if (!window.XLSX) { setError('Librería de Excel no lista'); return; }
    if (!productos) { setError('Catálogo aún cargando, espera unos segundos'); return; }
    setError(null);
    setStage('parsing');

    try {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const p = parseExcelCatalogo(wb);
      if (p.errores.length > 0) {
        setError(p.errores.join('. '));
        setStage('idle');
        return;
      }
      const a = analizarCambios(p.rows, productos);
      setAnalisis(a);

      // Safeguard: si va a ocultar más de la mitad
      const ratio = a.faltantes.length / Math.max(productos.filter(x => x.disponible !== false).length, 1);
      setWarningOcultar(ratio >= 0.5);

      setStage('preview');
    } catch (e) {
      setError('Error parseando Excel: ' + e.message);
      setStage('idle');
    }
  }, [productos]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  }, [handleFile]);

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
    setApplyMsg(null);
  };

  // ============ RENDER ============

  return (
    <div className="admin-tasa">
      <div className="admin-tasa__card" style={{ maxWidth: 920 }}>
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
            <div style={{ background: '#F7F9FB', borderRadius: 8, padding: 18, marginBottom: 20, fontSize: 13, lineHeight: 1.6, color: '#444' }}>
              <strong style={{ color: '#222' }}>Pasos:</strong>
              <ol style={{ margin: '8px 0 0', paddingLeft: 22 }}>
                <li>Descarga la planilla con todos los productos del catálogo</li>
                <li>Edítala en tu computadora: precios, nombres, agrega o quita productos</li>
                <li>Súbela aquí — verás un resumen antes de aplicar</li>
              </ol>
            </div>

            <button onClick={handleDescargar} disabled={!productos || !sheetReady} style={bigBtn('primary')}>
              <div style={{ fontSize: 18, marginBottom: 4 }}>📥</div>
              <div style={{ fontWeight: 500 }}>Descargar planilla</div>
              <div style={{ fontSize: 12, opacity: 0.85, marginTop: 4 }}>
                {productos ? `Excel con ${productos.length} productos actuales` : 'Cargando catálogo...'}
              </div>
            </button>

            <div
              onDragOver={e => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => document.getElementById('rt-xlsx-input').click()}
              style={bigBtn('drop')}
            >
              <div style={{ fontSize: 18, marginBottom: 4 }}>📤</div>
              <div style={{ fontWeight: 500 }}>Subir planilla editada</div>
              <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>
                Arrastra el archivo aquí o haz clic para seleccionarlo
              </div>
              <input
                id="rt-xlsx-input"
                type="file"
                accept=".xlsx,.xls"
                onChange={e => handleFile(e.target.files[0])}
                style={{ display: 'none' }}
              />
            </div>

            {!sheetReady && <p style={hintStyle}>Cargando librería de Excel...</p>}
          </>
        )}

        {stage === 'parsing' && (
          <p style={{ textAlign: 'center', padding: '40px 0' }}>Procesando Excel...</p>
        )}

        {stage === 'preview' && analisis && (
          <>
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
                ⚠️ <strong>Atención:</strong> el Excel tiene menos de la mitad de productos que el catálogo actual.
                Se van a ocultar <strong>{analisis.faltantes.length}</strong> productos.
                Si no es lo que quieres, cancela y revisa el Excel.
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
                        <td style={tdRight}>
                          {u.sets.precio != null ? `$${u.sets.precio.toFixed(2)}` : '—'}
                        </td>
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
                        <td style={{ ...tdLeft, fontSize: 12 }}>{c.doc.categoria}</td>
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
                  Estos productos están en el catálogo pero no en el Excel. Quedarán ocultos (no se borran).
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

const tableStyle = { width: '100%', fontSize: 13, borderCollapse: 'collapse' };
const tdLeft = { textAlign: 'left', padding: '4px 6px' };
const tdRight = { textAlign: 'right', padding: '4px 6px' };
const hintStyle = { fontSize: 12, color: '#999', textAlign: 'center', marginTop: 12 };

function bigBtn(variant) {
  if (variant === 'primary') {
    return {
      display: 'block', width: '100%', padding: '24px 20px', borderRadius: 8, marginBottom: 12,
      cursor: 'pointer', textAlign: 'center', border: 'none',
      background: '#1a73e8', color: 'white', fontFamily: 'inherit', fontSize: 14,
    };
  }
  // drop
  return {
    display: 'block', width: '100%', padding: '24px 20px', borderRadius: 8, marginBottom: 12,
    cursor: 'pointer', textAlign: 'center',
    border: '2px dashed #ccd', background: '#fafbfc', color: '#333',
    fontFamily: 'inherit', fontSize: 14,
  };
}
