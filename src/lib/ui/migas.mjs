/**
 * Migas de pan del panel a partir de la URL.
 *
 * Puro a propósito: no toca React ni red, así se testea con `node --test`.
 *
 * La miga de detalle se arma con el segmento de la URL, no con el nombre del
 * registro: el shell vive en el layout y no recibe los `params` de la página.
 * El nombre completo ya está en el título de la ficha, así que pedirlo acá
 * costaría un segundo fetch (o un parpadeo al hidratar) por algo que la URL
 * ya identifica.
 */

/** Módulo al que pertenece la ruta; sin coincidencia, el primero. */
export function moduloActual(pathname, modulos = []) {
  return (
    modulos.find(
      (modulo) =>
        pathname === modulo.href || pathname.startsWith(`${modulo.href}/`),
    ) ??
    modulos[0] ??
    null
  );
}

/**
 * Ruta → migas `{ label, href? }`.
 *
 * La última miga no lleva `href` (es la página actual). Un segmento profundo
 * después del detalle se muestra crudo: hoy no hay rutas así y adivinar un
 * prefijo sería peor que mostrar el segmento tal cual.
 */
export function migasDePan(pathname, modulos = []) {
  const modulo = moduloActual(pathname, modulos);
  if (!modulo) return [];

  const migas = [
    { label: "Sistema" },
    { label: modulo.title, href: modulo.href },
  ];

  const resto = pathname.startsWith(`${modulo.href}/`)
    ? pathname.slice(modulo.href.length + 1)
    : "";

  const [primero, ...siguientes] = resto.split("/").filter(Boolean);

  if (primero) {
    migas.push({ label: `${modulo.detalle ?? "Detalle"} #${primero}` });
  }

  for (const segmento of siguientes) {
    migas.push({ label: segmento });
  }

  return migas;
}
