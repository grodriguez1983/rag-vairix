/**
 * =============================================================================
 * ENDPOINT DE INGESTA - Carga de documentos al Vector Store (Slide 14)
 * =============================================================================
 *
 * Este endpoint implementa el "Flujo 1: Ingesta" de la arquitectura:
 *
 *   Documento → Chunking → Embedding → Almacenar en SQLite
 *
 * Acepta dos formatos de entrada:
 * 1. Archivo (multipart/form-data): PDF o TXT
 * 2. Texto plano (JSON): { "content": "...", "title": "..." }
 *
 * Proceso paso a paso:
 * 1. Recibir el documento (archivo o texto)
 * 2. Extraer el texto (si es PDF, usar pdf-parse)
 * 3. Dividir en chunks con overlap (lib/chunker.ts)
 * 4. Para CADA chunk: generar su embedding (lib/embeddings.ts)
 * 5. Guardar chunk + embedding en SQLite (lib/vectorStore.ts)
 *
 * IMPORTANTE: Este proceso se hace UNA VEZ por documento.
 * Los embeddings quedan guardados en la DB para futuras búsquedas.
 *
 * POST /api/ingest
 * Body: multipart/form-data con campo "file", o JSON con "content" y "title"
 * Response: { "success": true, "chunksCreated": 5 }
 *
 * =============================================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { embed } from "@/lib/embeddings";
import { chunkText } from "@/lib/chunker";
import { addDocument } from "@/lib/vectorStore";
import { PDFParse } from "pdf-parse";

/**
 * Extrae texto de un archivo PDF usando pdf-parse.
 * Para documentos Word (.docx) se usaría una librería como "mammoth".
 */
async function extractPdfText(buffer: Buffer): Promise<string> {
  const pdf = new PDFParse({ data: new Uint8Array(buffer) });
  const result = await pdf.getText();
  await pdf.destroy();
  return result.text;
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let content: string;
    let title: string;

    // --- Paso 1: Recibir el documento ---
    // Detectamos si viene como archivo (multipart) o como texto (JSON)
    if (contentType.includes("multipart/form-data")) {
      // Modo archivo: el usuario subió un PDF o TXT
      const formData = await req.formData();
      const file = formData.get("file") as File | null;

      if (!file) {
        return NextResponse.json(
          { error: "No se recibió ningún archivo" },
          { status: 400 }
        );
      }

      // Usamos el nombre del archivo (sin extensión) como título
      title = file.name.replace(/\.[^.]+$/, "");
      const buffer = Buffer.from(await file.arrayBuffer());

      // --- Paso 2: Extraer texto ---
      // Si es PDF, extraemos el texto. Si es TXT, leemos directo.
      if (file.name.endsWith(".pdf")) {
        content = await extractPdfText(buffer);
      } else {
        content = buffer.toString("utf-8");
      }
    } else {
      // Modo texto: el usuario pegó contenido directamente
      const body = await req.json();
      content = body.content;
      title = body.title || "Sin título";
    }

    if (!content || typeof content !== "string" || !content.trim()) {
      return NextResponse.json(
        { error: "El campo 'content' es requerido" },
        { status: 400 }
      );
    }

    // --- Paso 2.5: Limpieza de texto ---
    // Removemos artefactos comunes del web scraping: headers, footers,
    // paginación, URLs repetidas, timestamps, etc.
    // Esto mejora la calidad de los embeddings al eliminar "ruido".
    content = content
      .replace(/\d+\/\d+\/\d+,\s*\d+:\d+\s*[ap]\.?\s*m\.?\s*/gi, "")  // timestamps (3/3/26, 3:08 p.m.)
      .replace(/https?:\/\/[^\s]+/g, "")                                 // URLs
      .replace(/--\s*\d+\s*of\s*\d+\s*--/g, "")                         // paginación (-- 22 of 27 --)
      .replace(/Referencias al artículo\s*/g, "")                        // "Referencias al artículo" repetido (ruido legal)
      .replace(/\(\*\)Notas:[\s\S]*?(?=\n[A-Z])/g, "")                  // bloques de notas legislativas
      .replace(/Ver en esta norma,.*?\./g, "")                           // referencias cruzadas
      .replace(/Redacción dada por:.*?\./g, "")                          // historial de redacciones
      .replace(/TEXTO ORIGINAL:.*?\./g, "")                              // texto original refs
      .replace(/Numeral.*?agregado.*?\./g, "")                           // numeral agregado refs
      .replace(/\n{3,}/g, "\n\n")                                        // múltiples líneas vacías
      .trim();

    // --- Paso 3: Chunking ---
    // Dividimos el texto en fragmentos de ~1200 chars con overlap de 150.
    const chunks = chunkText(content);
    let chunksCreated = 0;

    // --- Pasos 4 y 5: Embedding + Almacenamiento ---
    // Para CADA chunk:
    // 1. Generamos su embedding (vector de 384 dimensiones)
    // 2. Lo guardamos en SQLite junto con el texto y metadata
    for (const chunk of chunks) {
      const embedding = await embed(chunk);       // Texto → Vector
      addDocument(chunk, embedding, { title });    // Guardar en DB
      chunksCreated++;
    }

    return NextResponse.json({ success: true, chunksCreated });
  } catch (error) {
    console.error("Error en ingesta:", error);
    return NextResponse.json(
      { error: "Error procesando el documento" },
      { status: 500 }
    );
  }
}
