/**
 * =============================================================================
 * GENERACIÓN CON LLM - La "G" de RAG (Slide 18)
 * =============================================================================
 *
 * Este módulo se encarga del último paso de RAG: la Generación.
 * Toma la pregunta del usuario + el contexto recuperado y genera
 * una respuesta informada usando un LLM (GPT-4o-mini).
 *
 * Flujo completo de RAG (Slide 5):
 *   1. Query     → El usuario pregunta algo
 *   2. Embed     → Convertimos la pregunta en vector (lib/embeddings.ts)
 *   3. Search    → Buscamos documentos similares (lib/vectorStore.ts)
 *   4. Retrieve  → Recuperamos los chunks más relevantes
 *   5. Augment   → Construimos el prompt con contexto ← ESTE MÓDULO
 *   6. Generate  → El LLM genera la respuesta final   ← ESTE MÓDULO
 *
 * ¿Por qué GPT-4o-mini?
 * - Rápido: responde en ~1-2 segundos
 * - Económico: ~$0.15 por millón de tokens de input
 * - Suficiente: para la mayoría de casos de Q&A con contexto
 * - Alternativas: Claude, Llama local, Gemini, etc.
 *
 * NOTA: Los embeddings son locales y gratuitos (@xenova/transformers).
 * Solo pagamos por esta llamada al LLM para la generación final.
 * Esto hace que RAG sea mucho más económico que usar APIs para todo.
 *
 * =============================================================================
 */

import OpenAI from "openai";

/** Singleton del cliente de OpenAI */
let openai: OpenAI | null = null;

/**
 * Obtiene (o crea) el cliente de OpenAI.
 * La API key viene de la variable de entorno OPENAI_API_KEY.
 */
function getClient(): OpenAI {
  if (!openai) {
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openai;
}

/**
 * Genera una respuesta basada en la pregunta del usuario y el contexto recuperado.
 * Este es el paso de "Augmented Generation" de RAG.
 *
 * El prompt tiene tres partes críticas:
 *
 * 1. SYSTEM PROMPT (instrucciones al LLM):
 *    - "Responde basándote ÚNICAMENTE en el contexto proporcionado"
 *      → Esto es CRUCIAL: le decimos al LLM que NO invente
 *    - "Si no tienes información, dilo"
 *      → Mejor admitir ignorancia que alucinar
 *    - "Cita las fuentes usando [Fuente N]"
 *      → Permite al usuario verificar la información
 *
 * 2. CONTEXTO (los chunks recuperados):
 *    - Formateados como [Fuente 1]: texto, [Fuente 2]: texto, etc.
 *    - Típicamente 3-5 chunks más relevantes
 *
 * 3. PREGUNTA del usuario
 *
 * Tips de prompt engineering para RAG:
 * - Especificar el tono o formato de respuesta
 * - Pedir que cite fuentes
 * - Agregar "Si no sabes, di que no tienes información"
 * - El prompt es donde más van a iterar en un proyecto RAG real
 *
 * @param query - La pregunta original del usuario
 * @param contexts - Array de textos relevantes recuperados del vector store
 * @returns La respuesta generada por el LLM
 */
export async function generateAnswer(
  query: string,
  contexts: string[]
): Promise<string> {
  // --- Paso 5: AUGMENT ---
  // Formateamos el contexto recuperado con etiquetas de fuente
  // para que el LLM pueda citar de dónde viene la información
  const contextText = contexts
    .map((c, i) => `[Fuente ${i + 1}]: ${c}`)
    .join("\n\n");

  // --- Paso 6: GENERATE ---
  // Enviamos al LLM: instrucciones + contexto + pregunta
  const response = await getClient().chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `Eres un asistente útil que responde preguntas basándose en el contexto proporcionado.
Usa la información del contexto para construir una respuesta completa y precisa.
Si el contexto contiene información parcial, responde con lo que tengas disponible e indica qué aspectos no están cubiertos.
Solo di que no tienes información si el contexto no tiene NADA relacionado con la pregunta.
Cita las fuentes relevantes en tu respuesta usando [Fuente N].
Responde en el mismo idioma en que se hace la pregunta.`,
      },
      {
        role: "user",
        content: `Contexto:\n${contextText}\n\nPregunta: ${query}`,
      },
    ],
    // temperature 0.3 = respuestas más determinísticas y precisas
    // (ideal para Q&A donde queremos fidelidad al contexto, no creatividad)
    temperature: 0.3,
    max_tokens: 1000,
  });

  return response.choices[0]?.message?.content || "No se pudo generar una respuesta.";
}
