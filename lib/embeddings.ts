/**
 * =============================================================================
 * EMBEDDINGS - El corazón de RAG (Slide 6 y 16)
 * =============================================================================
 *
 * Este módulo convierte texto en vectores numéricos (embeddings).
 *
 * ¿Qué es un embedding?
 * Es una representación numérica del SIGNIFICADO de un texto.
 * "Gato negro" → [0.23, -0.45, 0.87, ...] (384 números)
 *
 * ¿Por qué funciona?
 * El modelo fue entrenado con millones de textos y aprendió que:
 * - "gato" y "felino" aparecen en contextos similares → vectores cercanos
 * - "gato" y "automóvil" no → vectores lejanos
 *
 * Ejemplo de similitud:
 * - "Gato negro" vs "Felino oscuro"  → similitud 0.92 (casi idénticos)
 * - "Gato negro" vs "Carro rojo"     → similitud 0.15 (sin relación)
 *
 * Esto es MUY diferente a búsqueda por palabras:
 * Con palabras, "Gato negro" y "Felino oscuro" NO matchean (0 palabras en común).
 * Con embeddings, son casi idénticos semánticamente.
 *
 * Modelo usado: paraphrase-multilingual-MiniLM-L12-v2
 * - Multilingüe: soporta 50+ idiomas (español, inglés, portugués, etc.)
 * - Tamaño: ~118MB (corre localmente, sin API, sin costo)
 * - Dimensiones: 384 (cada texto se convierte en 384 números)
 * - Librería: @xenova/transformers (Transformers.js para Node.js/browser)
 *
 * NOTA: El modelo anterior (all-MiniLM-L6-v2) era más liviano (23MB) pero
 * fue entrenado principalmente en inglés. Para textos en español (como documentos
 * legales) las similitudes eran bajas (~50%). El modelo multilingüe mejora
 * significativamente la calidad de búsqueda en español.
 *
 * =============================================================================
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pipeline: any = null;

/**
 * Singleton Pattern: carga el modelo de embeddings una sola vez.
 *
 * ¿Por qué singleton?
 * Cargar el modelo toma ~2-3 segundos (descarga 23MB la primera vez).
 * No queremos repetir esa carga en cada request.
 * Lo cargamos una vez y lo reutilizamos en toda la vida del servidor.
 *
 * "pipeline" es una abstracción de Transformers.js que nos permite usar
 * modelos de Machine Learning con una API simple, sin necesidad de
 * entender los detalles internos del modelo.
 */
async function getPipeline() {
  if (!pipeline) {
    // Import dinámico: solo cargamos la librería cuando se necesita por primera vez
    const { pipeline: createPipeline } = await import("@xenova/transformers");

    // "feature-extraction" = tarea de extraer características (embeddings) del texto
    // "Xenova/paraphrase-multilingual-MiniLM-L12-v2" = modelo multilingüe (50+ idiomas)
    // Mucho mejor que all-MiniLM-L6-v2 para textos en español
    pipeline = await createPipeline(
      "feature-extraction",
      "Xenova/paraphrase-multilingual-MiniLM-L12-v2"
    );
  }
  return pipeline;
}

/**
 * Convierte un texto en un vector de 384 dimensiones.
 *
 * Esta es la función más importante de todo el proyecto.
 * Es usada tanto para documentos (en la ingesta) como para queries (en la búsqueda).
 *
 * IMPORTANTE: Usamos el MISMO modelo para documentos y queries.
 * Ambos deben vivir en el mismo "espacio vectorial" para que la
 * comparación de similitud tenga sentido.
 *
 * @param text - Cualquier texto: un chunk de documento o una pregunta del usuario
 * @returns Array de 384 números que representan el significado del texto
 *
 * Opciones clave:
 * - pooling: "mean" → promedia los vectores de todos los tokens del texto.
 *   Así obtenemos UN vector que representa todo el texto, sin importar su longitud.
 * - normalize: true → normaliza el vector a longitud 1.
 *   Esto es necesario para que la similitud coseno funcione correctamente.
 *   (La dirección importa, no la magnitud)
 */
export async function embed(text: string): Promise<number[]> {
  const extractor = await getPipeline();
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return Array.from(output.data as Float32Array);
}
