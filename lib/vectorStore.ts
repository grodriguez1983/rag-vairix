/**
 * =============================================================================
 * VECTOR STORE - Base de datos de vectores (Slides 17 y 21)
 * =============================================================================
 *
 * Este módulo es el "corazón" de RAG: almacena documentos con sus embeddings
 * y permite buscar por similitud semántica.
 *
 * ¿Qué es un Vector Store?
 * Es una base de datos optimizada para guardar y buscar vectores (arrays de números).
 * En nuestro caso, cada documento tiene:
 * - El texto original (content)
 * - Su embedding: un vector de 384 números que representa su significado
 * - Metadata opcional (título, fuente, etc.)
 *
 * Tecnología usada: SQLite con better-sqlite3
 * ¿Por qué SQLite?
 * - Simple: no requiere instalar un servidor de base de datos
 * - Portable: toda la DB es un solo archivo (rag.db)
 * - Suficiente: para prototipos y hasta ~100K chunks funciona bien
 *
 * NOTA: SQLite NO tiene búsqueda vectorial nativa. Implementamos
 * similitud coseno por fuerza bruta en código (traemos todos los documentos
 * y comparamos). Para producción con millones de docs, usar pgvector,
 * Pinecone, o sqlite-vec que implementan índices ANN (Approximate Nearest Neighbor).
 *
 * Alternativa para producción: PostgreSQL + pgvector (ver Slide 20)
 * - Tipo de dato `vector(384)` nativo
 * - Índice IVFFlat para búsqueda aproximada rápida
 * - Operador `<=>` para distancia coseno en SQL
 *
 * =============================================================================
 */

import Database from "better-sqlite3";
import path from "path";

/** Ruta al archivo de base de datos SQLite */
const DB_PATH = path.join(process.cwd(), "rag.db");

/** Singleton de la conexión a la base de datos */
let db: Database.Database | null = null;

/**
 * Obtiene (o crea) la conexión a la base de datos.
 * Usa singleton pattern por la misma razón que el embedder:
 * no queremos abrir una conexión nueva en cada request.
 *
 * WAL (Write-Ahead Logging) mejora la concurrencia:
 * permite lecturas simultáneas mientras se escribe.
 */
function getDB(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    initDB(db);
  }
  return db;
}

/**
 * Crea la tabla de documentos si no existe.
 *
 * Esquema:
 * - id:         Identificador único autoincremental
 * - content:    El texto del chunk (fragmento del documento original)
 * - embedding:  Vector de 384 números, guardado como JSON string
 *               (ej: "[0.23, -0.45, 0.87, ...]")
 * - metadata:   Información adicional en JSON (título, fuente, fecha, etc.)
 * - created_at: Timestamp de cuándo se ingirió el documento
 *
 * En PostgreSQL con pgvector, "embedding" sería de tipo `vector(384)`
 * en lugar de TEXT, lo que permite búsqueda vectorial nativa.
 */
function initDB(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      embedding TEXT NOT NULL,
      metadata TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

/**
 * Guarda un chunk con su embedding en la base de datos.
 * Se llama durante la ingesta (Flujo 1 de la arquitectura, Slide 14).
 *
 * El embedding se serializa como JSON string porque SQLite no tiene
 * tipo de dato vector nativo. En pgvector sería un INSERT directo.
 *
 * @param content   - Texto del chunk
 * @param embedding - Vector de 384 dimensiones (resultado de embed())
 * @param metadata  - Info adicional como { title: "nombre-del-doc" }
 */
export function addDocument(
  content: string,
  embedding: number[],
  metadata: object = {}
) {
  const database = getDB();
  const stmt = database.prepare(
    "INSERT INTO documents (content, embedding, metadata) VALUES (?, ?, ?)"
  );
  stmt.run(content, JSON.stringify(embedding), JSON.stringify(metadata));
}

/**
 * Obtiene todos los documentos (para listar en la UI).
 * No incluye el embedding porque no lo necesitamos para mostrar.
 */
export function getAllDocuments() {
  const database = getDB();
  const rows = database
    .prepare("SELECT id, content, metadata, created_at FROM documents")
    .all() as Array<{
    id: number;
    content: string;
    metadata: string;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    content: row.content,
    metadata: JSON.parse(row.metadata),
    created_at: row.created_at,
  }));
}

/**
 * Elimina todos los chunks de un documento por su título.
 * Como un documento se divide en múltiples chunks durante la ingesta,
 * borramos todos los chunks que comparten el mismo título en metadata.
 *
 * @param title - Título del documento a eliminar
 * @returns Cantidad de chunks eliminados
 */
export function deleteDocumentByTitle(title: string): number {
  const database = getDB();
  const rows = database
    .prepare("SELECT id, metadata FROM documents")
    .all() as Array<{ id: number; metadata: string }>;

  const idsToDelete = rows
    .filter((row) => {
      const metadata = JSON.parse(row.metadata);
      return metadata.title === title;
    })
    .map((row) => row.id);

  if (idsToDelete.length === 0) return 0;

  const placeholders = idsToDelete.map(() => "?").join(",");
  const stmt = database.prepare(
    `DELETE FROM documents WHERE id IN (${placeholders})`
  );
  const result = stmt.run(...idsToDelete);
  return result.changes;
}

/**
 * =============================================================================
 * SIMILITUD COSENO (Slide 21)
 * =============================================================================
 *
 * Mide el ángulo entre dos vectores. No le importa la magnitud, solo la dirección.
 *
 * Fórmula:
 *                    A · B           (producto punto)
 *   cos(θ) = ─────────────────── = ─────────────────────
 *              ||A|| × ||B||      (producto de las normas)
 *
 * Resultado:
 * -  1 = vectores idénticos (apuntan en la misma dirección)
 * -  0 = vectores perpendiculares (sin relación)
 * - -1 = vectores opuestos
 *
 * En la práctica con embeddings de texto, la mayoría de comparaciones
 * útiles están entre 0.3 y 0.95.
 *
 * ¿Por qué coseno y no distancia euclidiana?
 * Porque los embeddings normalizados hacen que la magnitud sea irrelevante.
 * Un texto largo y uno corto que dicen lo mismo no deberían ser "diferentes".
 * El coseno ignora esa diferencia de escala y solo compara dirección/significado.
 *
 * @param a - Vector del embedding A (ej: el embedding de la query)
 * @param b - Vector del embedding B (ej: el embedding de un documento)
 * @returns Número entre -1 y 1 (más cercano a 1 = más similares)
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  let dotProduct = 0; // Producto punto: Σ(ai × bi)
  let normA = 0;      // Norma de A al cuadrado: Σ(ai²)
  let normB = 0;      // Norma de B al cuadrado: Σ(bi²)

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  // Dividimos producto punto entre el producto de las normas
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Busca los documentos más similares a una query (Slide 17).
 *
 * Este es el paso de "Retrieval" en RAG:
 * 1. Trae TODOS los documentos de la base de datos
 * 2. Calcula la similitud coseno de cada uno con la query
 * 3. Ordena de mayor a menor similitud
 * 4. Devuelve los top K más relevantes
 *
 * Complejidad: O(n) donde n = cantidad de documentos.
 * Para millones de documentos esto es lento. Soluciones:
 * - pgvector con índice IVFFlat o HNSW → búsqueda en O(log n)
 * - Pinecone, Faiss, Qdrant → bases de datos vectoriales especializadas
 * - sqlite-vec → extensión de SQLite con búsqueda vectorial
 *
 * Pero para prototipos y hasta ~100K chunks, fuerza bruta funciona bien.
 *
 * @param queryEmbedding - Vector de la pregunta del usuario
 * @param topK - Cantidad de resultados a devolver (default: 3)
 * @returns Los topK documentos más similares con su score de similitud
 */
export function searchSimilar(queryEmbedding: number[], topK: number = 3) {
  const database = getDB();
  const rows = database
    .prepare("SELECT id, content, embedding, metadata, created_at FROM documents")
    .all() as Array<{
    id: number;
    content: string;
    embedding: string;
    metadata: string;
    created_at: string;
  }>;

  // Para cada documento, calculamos qué tan similar es a la query
  const scored = rows.map((row) => {
    // Deserializamos el embedding de JSON string a array de números
    const embedding = JSON.parse(row.embedding) as number[];
    // Calculamos similitud coseno entre la query y este documento
    const similarity = cosineSimilarity(queryEmbedding, embedding);
    return {
      id: row.id,
      content: row.content,
      metadata: JSON.parse(row.metadata),
      created_at: row.created_at,
      similarity, // Score de 0 a 1 (más alto = más relevante)
    };
  });

  // Ordenamos por similitud descendente y tomamos los top K
  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, topK);
}
