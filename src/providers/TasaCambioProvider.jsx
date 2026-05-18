import { useEffect } from 'react';
import { client, configuracionQuery } from '../lib/sanity';
import { useTasaStore } from '../lib/store';

export function TasaCambioProvider({ children }) {
  const setConfig = useTasaStore(s => s.setConfig);

  useEffect(() => {
    client.fetch(configuracionQuery).then(data => {
      if (data) setConfig(data);
    }).catch(err => {
      console.warn('[Configuracion] No se pudo cargar:', err.message);
    });
  }, [setConfig]);

  return children;
}
