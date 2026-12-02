'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { listarClientes, listarLotes } from '@/components/panel/carga-api';

const PanelContext = createContext(null);

const BADGES_VACIOS = { clientes: 0, lotes: 0 };

/**
 * Estado compartido por el shell del panel y sus módulos.
 *
 * Vive en el layout, así que sobrevive a la navegación entre `/clientes` y
 * `/lotes`: los contadores del sidebar y los PDFs identificados en esta sesión
 * no se pierden al cambiar de módulo.
 */
export function PanelProvider({ children }) {
  const [badges, setBadges] = useState(BADGES_VACIOS);
  // Los PDFs identificados viven solo en la sesión del navegador. Se guardan
  // acá, y no en el módulo de lotes, para que cambiar de ruta no los borre.
  const [extractedPdfs, setExtractedPdfs] = useState([]);

  /**
   * Relee los totales que muestran los badges. Es informativo: si falla, se
   * conserva el último valor en lugar de romper el panel.
   */
  const refreshBadges = useCallback(async () => {
    try {
      const [directorio, lotes] = await Promise.all([
        listarClientes({ limit: 1 }),
        listarLotes({ limit: 1 }),
      ]);

      setBadges({ clientes: directorio.total, lotes: lotes.total });
    } catch {
      // Sin badges actualizados el panel sigue siendo usable.
    }
  }, []);

  useEffect(() => {
    let vigente = true;

    Promise.all([listarClientes({ limit: 1 }), listarLotes({ limit: 1 })])
      .then(([directorio, lotes]) => {
        if (!vigente) return;

        setBadges({ clientes: directorio.total, lotes: lotes.total });
      })
      .catch(() => {
        // Sin badges actualizados el panel sigue siendo usable.
      });

    return () => {
      vigente = false;
    };
  }, []);

  const value = useMemo(
    () => ({ badges, refreshBadges, extractedPdfs, setExtractedPdfs }),
    [badges, refreshBadges, extractedPdfs],
  );

  return <PanelContext value={value}>{children}</PanelContext>;
}

export function usePanel() {
  const contexto = useContext(PanelContext);

  if (!contexto) {
    throw new Error('usePanel debe usarse dentro de PanelProvider');
  }

  return contexto;
}
