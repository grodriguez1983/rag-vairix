/**
 * =============================================================================
 * CHUNKER - División inteligente de texto (Slide 7 y 19)
 * =============================================================================
 *
 * Antes de crear embeddings, necesitamos dividir documentos en pedazos
 * más pequeños. Esto se llama "chunking".
 *
 * ¿Por qué no hacer un embedding del documento entero?
 * 1. Los LLMs tienen límite de contexto (no podemos pasarle 50 documentos enormes)
 * 2. La precisión mejora con chunks más pequeños: es mejor encontrar EL párrafo
 *    específico que habla de devoluciones, no un documento de 20 páginas
 * 3. Los modelos de embedding también tienen límite de tokens
 *
 * Estrategia usada: Fixed Size + Overlap + Smart Breaks
 * - Tamaño fijo de ~800 caracteres por chunk (suficiente para artículos legales)
 * - Solapamiento (overlap) de 150 caracteres entre chunks consecutivos (~19%)
 * - Corte inteligente en puntos o saltos de línea (no corta oraciones a la mitad)
 *
 * Ejemplo visual (overlap de 2 palabras):
 *   Chunk 1: [El gato negro saltó por la ventana]
 *   Chunk 2:                      [la ventana y corrió hacia el jardín]
 *                                  ^^^^^^^^^^
 *                                   overlap
 *
 * El overlap asegura que si una idea está en el borde entre dos chunks,
 * aparezca completa en al menos uno de ellos.
 *
 * =============================================================================
 */

interface ChunkOptions {
  /** Tamaño máximo de cada chunk en caracteres (default: 800) */
  chunkSize?: number;
  /** Caracteres de solapamiento entre chunks consecutivos (default: 150) */
  overlap?: number;
}

/**
 * Divide un texto largo en fragmentos (chunks) más pequeños.
 *
 * Algoritmo:
 * 1. Si el texto cabe en un solo chunk, lo devolvemos tal cual
 * 2. Recorremos el texto con un puntero `start`
 * 3. Tomamos `chunkSize` caracteres desde `start`
 * 4. Buscamos un punto natural de corte (punto "." o salto de línea "\n")
 * 5. Avanzamos el puntero restando el overlap (para crear solapamiento)
 *
 * @param text - Texto completo del documento
 * @param options - Configuración de tamaño y overlap
 * @returns Array de strings, cada uno es un chunk del documento
 *
 * Recomendación práctica:
 * - Chunks de 300-500 caracteres son un buen punto de partida
 * - Overlap de 10-20% del tamaño del chunk
 * - Experimentar según los datos: documentos técnicos pueden necesitar chunks más grandes
 */
export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const { chunkSize = 1200, overlap = 150 } = options;
  const chunks: string[] = [];

  // Caso base: si el texto es más corto que un chunk, devolvemos todo
  if (text.length <= chunkSize) {
    return [text.trim()].filter(Boolean);
  }

  let start = 0;
  while (start < text.length) {
    let end = start + chunkSize;

    // --- Corte inteligente ---
    // No cortamos en cualquier lugar: buscamos el último punto "."
    // o salto de línea "\n" dentro del rango del chunk.
    // Así evitamos cortar oraciones a la mitad.
    if (end < text.length) {
      const slice = text.slice(start, end);
      const lastPeriod = slice.lastIndexOf(".");
      const lastNewline = slice.lastIndexOf("\n");
      const breakPoint = Math.max(lastPeriod, lastNewline);

      // Solo usamos el punto de corte si está después del 30% del chunk.
      // Esto evita chunks excesivamente pequeños si el punto está muy al inicio.
      if (breakPoint > chunkSize * 0.3) {
        end = start + breakPoint + 1; // +1 para incluir el punto/newline
      }
    }

    const chunk = text.slice(start, end).trim();
    if (chunk) {
      chunks.push(chunk);
    }

    // --- Overlap ---
    // En lugar de avanzar al final del chunk, retrocedemos `overlap` caracteres.
    // Esto crea solapamiento: los últimos 50 chars del chunk N
    // son los primeros 50 chars del chunk N+1.
    start = end - overlap;
    if (start >= text.length) break;
  }

  return chunks;
}
