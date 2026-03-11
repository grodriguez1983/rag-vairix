/**
 * =============================================================================
 * ENDPOINT DE CHAT - El flujo completo de RAG en acción (Slide 18)
 * =============================================================================
 *
 * Este endpoint implementa los 6 pasos del flujo RAG (Slide 5):
 *
 *   Usuario pregunta → Embed → Search → Retrieve → Augment → Generate → Respuesta
 *
 * Es el "corazón" de la aplicación: orquesta embeddings, vector store y LLM.
 *
 * Ejemplo de flujo:
 *   1. Usuario: "¿Cuál es la política de devoluciones?"
 *   2. Embed:   query → [0.12, -0.34, 0.56, ...] (384 números)
 *   3. Search:  buscar chunks similares en la DB
 *   4. Retrieve: obtener top 3 chunks más relevantes
 *   5. Augment:  construir prompt con: instrucciones + contexto + pregunta
 *   6. Generate: GPT-4o-mini genera respuesta basada en el contexto
 *
 * POST /api/chat
 * Body: { "query": "tu pregunta aquí" }
 * Response: { "answer": "respuesta del LLM", "sources": [...] }
 *
 * =============================================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { embed } from "@/lib/embeddings";
import { searchSimilar } from "@/lib/vectorStore";
import { generateAnswer } from "@/lib/openai";

export async function POST(req: NextRequest) {
  try {
    // --- Paso 1: QUERY ---
    // Recibimos la pregunta del usuario
    const { query } = await req.json();

    if (!query || typeof query !== "string") {
      return NextResponse.json(
        { error: "El campo 'query' es requerido" },
        { status: 400 }
      );
    }

    // --- Paso 2: EMBED ---
    // Convertimos la pregunta en un vector de 384 dimensiones.
    // Usamos el MISMO modelo que para los documentos (all-MiniLM-L6-v2).
    // Esto es crucial: query y documentos deben estar en el mismo espacio vectorial.
    const queryEmbedding = await embed(query);

    // --- Pasos 3 y 4: SEARCH + RETRIEVE ---
    // Buscamos los 5 chunks más similares semánticamente a la pregunta.
    // Más chunks = más contexto para que el LLM arme una respuesta completa.
    const allResults = searchSimilar(queryEmbedding, 5);

    // Si no hay ningún documento en la base de datos
    if (allResults.length === 0) {
      return NextResponse.json({
        answer:
          "No hay documentos ingresados aún. Por favor, sube algunos documentos primero.",
        sources: [],
      });
    }

    // Filtramos por un umbral mínimo de similitud (0.4) para descartar
    // chunks que son "ruido" y podrían confundir al LLM.
    const results = allResults.filter((r) => r.similarity >= 0.4);

    // Hay documentos pero ninguno es suficientemente relevante
    if (results.length === 0) {
      return NextResponse.json({
        answer:
          "No encontré información suficientemente relevante en los documentos cargados para responder esta pregunta.",
        sources: [],
      });
    }

    // --- Pasos 5 y 6: AUGMENT + GENERATE ---
    // Extraemos el texto de los chunks recuperados
    const contexts = results.map((r) => r.content);
    // generateAnswer() construye el prompt con contexto y llama al LLM
    const answer = await generateAnswer(query, contexts);

    // Preparamos las fuentes para mostrar en la UI
    // (texto truncado + score de similitud + título del documento)
    const sources = results.map((r) => ({
      content: r.content.slice(0, 150) + (r.content.length > 150 ? "..." : ""),
      similarity: Math.round(r.similarity * 100) / 100,
      title: r.metadata?.title || "Sin título",
    }));

    return NextResponse.json({ answer, sources });
  } catch (error) {
    console.error("Error en chat:", error);
    return NextResponse.json(
      { error: "Error procesando la pregunta" },
      { status: 500 }
    );
  }
}
