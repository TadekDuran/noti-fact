'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  listarClientes,
  listarLotes,
  listarResumenEntradas,
} from '@/components/panel/carga-api';

const PanelContext = createContext(null);

const BADGES_VACIOS = { clientes: 0, lotes: 0 };

/**
 * Slice de datos de clientes.
 *
 * `status` arranca en `loading` a propósito: la primera pantalla que lo pide
 * muestra el skeleton, no un frame vacío. `obsoleto` marca que otro módulo
 * cambió datos que este slice todavía no refleja; se refetchea en el próximo
 * montaje, sin castigar la navegación.
 */
function sliceClientesVacio() {
  return {
    filas: [],
    resumen: null,
    total: 0,
    status: 'loading',
    error: null,
    obsoleto: false,
  };
}

function sliceLotesVacio() {
  return {
    logs: [],
    total: 0,
    status: 'loading',
    error: null,
    obsoleto: false,
  };
}

/**
 * Estado compartido por el shell del panel y sus módulos.
 *
 * Vive en el layout, así que sobrevive a la navegación entre `/clientes` y
 * `/lotes`: los contadores del sidebar, los PDFs identificados en esta sesión
 * y los datos ya cargados no se pierden al cambiar de módulo.
 *
 * Los datos se cargan la primera vez que una pantalla los pide y quedan
 * cacheados. Volver a una pestaña no vuelve a pedirlos; solo se refetchean si
 * el propio módulo mutó algo (`forzar`) o si otro módulo lo marcó obsoleto.
 */
export function PanelProvider({ children }) {
  const [badges, setBadges] = useState(BADGES_VACIOS);
  // Los PDFs identificados viven solo en la sesión del navegador. Se guardan
  // acá, y no en el módulo de lotes, para que cambiar de ruta no los borre.
  const [extractedPdfs, setExtractedPdfs] = useState([]);

  const [clientes, setClientes] = useState(sliceClientesVacio);
  const [lotes, setLotes] = useState(sliceLotesVacio);

  // Espejo del estado para que las cargas sean callbacks estables: si
  // dependieran del estado, cada actualización las recrearía, el efecto del
  // módulo volvería a correr y no habríamos cacheado nada.
  const clientesRef = useRef(clientes);
  const lotesRef = useRef(lotes);

  // Promesa en vuelo: un segundo montaje (o Strict Mode en desarrollo) reusa
  // la misma request en lugar de duplicarla.
  const clientesEnVuelo = useRef(null);
  const lotesEnVuelo = useRef(null);
  const badgesPedidos = useRef(false);

  const aplicarClientes = useCallback((siguiente) => {
    clientesRef.current = siguiente;
    setClientes(siguiente);
  }, []);

  const aplicarLotes = useCallback((siguiente) => {
    lotesRef.current = siguiente;
    setLotes(siguiente);
  }, []);

  /**
   * Totales que muestran los badges. Se piden una sola vez por sesión; después
   * se derivan de los slices, así una acción no dispara un request de badges.
   */
  useEffect(() => {
    if (badgesPedidos.current) return;
    badgesPedidos.current = true;

    Promise.all([listarClientes({ limit: 1 }), listarLotes({ limit: 1 })])
      .then(([directorio, historial]) => {
        setBadges({ clientes: directorio.total, lotes: historial.total });
      })
      .catch(() => {
        // Sin badges actualizados el panel sigue siendo usable. El slice de
        // cada módulo los corrige en cuanto carga.
        badgesPedidos.current = false;
      });
  }, []);

  const cargarClientes = useCallback(
    async ({ forzar = false } = {}) => {
      const enVuelo = clientesEnVuelo.current;

      if (enVuelo) {
        if (!forzar) return enVuelo;
        // Un refresh pedido después de mutar no puede reusar una carga que
        // arrancó antes del cambio.
        await enVuelo;
      }

      const actual = clientesRef.current;

      if (!forzar && actual.status === 'ready' && !actual.obsoleto) {
        return actual;
      }
      if (clientesEnVuelo.current) {
        return clientesEnVuelo.current;
      }

      // Refrescar en segundo plano no debe reemplazar la tabla por un skeleton.
      if (actual.status !== 'ready') {
        aplicarClientes({ ...actual, status: 'loading', error: null });
      }

      const promesa = Promise.all([
        listarClientes({ limit: 200 }),
        listarResumenEntradas(),
      ])
        .then(([directorio, resumen]) => {
          const siguiente = {
            filas: directorio.clientes,
            resumen,
            total: directorio.total,
            status: 'ready',
            error: null,
            obsoleto: false,
          };

          aplicarClientes(siguiente);
          setBadges((previos) => ({ ...previos, clientes: directorio.total }));

          return siguiente;
        })
        .catch((falla) => {
          const siguiente = {
            ...clientesRef.current,
            status: 'error',
            error: falla?.message ?? 'No se pudieron cargar los clientes.',
          };

          aplicarClientes(siguiente);
          return siguiente;
        })
        .finally(() => {
          clientesEnVuelo.current = null;
        });

      clientesEnVuelo.current = promesa;

      return promesa;
    },
    [aplicarClientes],
  );

  const cargarLotes = useCallback(
    async ({ forzar = false } = {}) => {
      const enVuelo = lotesEnVuelo.current;

      if (enVuelo) {
        if (!forzar) return enVuelo;
        // Un refresh pedido después de mutar no puede reusar una carga que
        // arrancó antes del cambio.
        await enVuelo;
      }

      const actual = lotesRef.current;

      if (!forzar && actual.status === 'ready' && !actual.obsoleto) {
        return actual;
      }
      if (lotesEnVuelo.current) {
        return lotesEnVuelo.current;
      }

      if (actual.status !== 'ready') {
        aplicarLotes({ ...actual, status: 'loading', error: null });
      }

      const promesa = listarLotes({ limit: 200 })
        .then(({ total, logs }) => {
          const siguiente = {
            logs,
            total,
            status: 'ready',
            error: null,
            obsoleto: false,
          };

          aplicarLotes(siguiente);
          setBadges((previos) => ({ ...previos, lotes: total }));

          return siguiente;
        })
        .catch((falla) => {
          const siguiente = {
            ...lotesRef.current,
            status: 'error',
            error: falla?.message ?? 'No se pudieron cargar los lotes.',
          };

          aplicarLotes(siguiente);
          return siguiente;
        })
        .finally(() => {
          lotesEnVuelo.current = null;
        });

      lotesEnVuelo.current = promesa;

      return promesa;
    },
    [aplicarLotes],
  );

  /**
   * Marca un recurso para refetchear en el próximo montaje, sin pedirlo ahora.
   * Lo usa el módulo que cambió datos de otra pantalla: procesar un lote deja
   * viejo el resumen de entradas de Clientes.
   */
  const marcarObsoleto = useCallback(
    (recurso) => {
      if (recurso === 'clientes') {
        aplicarClientes({ ...clientesRef.current, obsoleto: true });
      } else if (recurso === 'lotes') {
        aplicarLotes({ ...lotesRef.current, obsoleto: true });
      }
    },
    [aplicarClientes, aplicarLotes],
  );

  const value = useMemo(
    () => ({
      badges,
      clientes,
      lotes,
      cargarClientes,
      cargarLotes,
      marcarObsoleto,
      extractedPdfs,
      setExtractedPdfs,
    }),
    [
      badges,
      clientes,
      lotes,
      cargarClientes,
      cargarLotes,
      marcarObsoleto,
      extractedPdfs,
    ],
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
