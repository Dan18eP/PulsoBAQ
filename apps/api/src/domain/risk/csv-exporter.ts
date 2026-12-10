import type { PrioritizedInmuebleExport } from "./types.js";

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  if (raw.includes(",") || raw.includes('"') || raw.includes("\n")) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Genera el CSV oficial UTF-8 con encabezado exacto:
 * `id_inmueble,puntaje,nivel,posicion_priorizacion`
 * ordenado ascendentemente por `posicion_priorizacion`.
 */
export function formatPrioritizationCsv(
  rows: readonly PrioritizedInmuebleExport[],
): string {
  const sorted = [...rows].sort(
    (a, b) => a.posicion_priorizacion - b.posicion_priorizacion,
  );

  const lines = ["id_inmueble,puntaje,nivel,posicion_priorizacion"];
  for (const row of sorted) {
    lines.push(
      [
        escapeCsvCell(row.id_inmueble),
        escapeCsvCell(row.puntaje),
        escapeCsvCell(row.nivel),
        escapeCsvCell(row.posicion_priorizacion),
      ].join(","),
    );
  }

  return `${lines.join("\n")}\n`;
}
