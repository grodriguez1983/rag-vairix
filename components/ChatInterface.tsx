/**
 * =============================================================================
 * CHAT INTERFACE - Interacción con el RAG (Flujos 2 y 3)
 * =============================================================================
 *
 * Este componente implementa la interfaz de chat donde el usuario
 * hace preguntas y recibe respuestas del sistema RAG.
 *
 * Flujo de una pregunta:
 * 1. Usuario escribe pregunta y presiona "Enviar"
 * 2. Se envía POST a /api/chat con la query
 * 3. El backend ejecuta el flujo RAG completo (embed → search → generate)
 * 4. Recibimos la respuesta + fuentes citadas
 * 5. Mostramos la respuesta con las fuentes y su % de similitud
 *
 * Las fuentes muestran:
 * - Título del documento de donde viene el chunk
 * - Porcentaje de similitud (qué tan relevante fue el chunk para la pregunta)
 * - Preview del contenido del chunk
 *
 * =============================================================================
 */

"use client";

import { useState, useRef, useEffect } from "react";

/** Fuente citada en la respuesta del RAG */
interface Source {
  content: string;     // Preview del chunk (primeros 150 chars)
  similarity: number;  // Score de similitud coseno (0 a 1)
  title: string;       // Título del documento original
}

/** Mensaje en el historial del chat */
interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];  // Solo las respuestas del asistente tienen fuentes
}

export default function ChatInterface() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll al último mensaje cuando se agrega uno nuevo
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  /**
   * Envía la pregunta al endpoint /api/chat que ejecuta el flujo RAG completo:
   * Embed query → Search similar → Retrieve chunks → Augment prompt → Generate answer
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const query = input.trim();
    setInput("");
    // Agregamos el mensaje del usuario inmediatamente (optimistic UI)
    setMessages((prev) => [...prev, { role: "user", content: query }]);
    setLoading(true);

    try {
      // Llamada al endpoint RAG
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });

      const data = await res.json();

      if (data.error) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Error: ${data.error}` },
        ]);
      } else {
        // La respuesta incluye el texto generado + las fuentes consultadas
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.answer, sources: data.sources },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Error de conexión con el servidor." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Área de mensajes */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4">
        {/* Placeholder cuando no hay mensajes */}
        {messages.length === 0 && (
          <div className="text-center text-gray-500 mt-20">
            <p className="text-lg">Pregunta sobre tus documentos</p>
            <p className="text-sm mt-2">
              Ingesta documentos a la izquierda y luego haz preguntas aquí
            </p>
          </div>
        )}

        {/* Historial de mensajes */}
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                msg.role === "user"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-100"
              }`}
            >
              <p className="text-sm whitespace-pre-wrap">{msg.content}</p>

              {/* Fuentes citadas: muestran de dónde viene la información */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-700">
                  <p className="text-xs text-gray-400 mb-2">Fuentes:</p>
                  {msg.sources.map((source, j) => (
                    <div
                      key={j}
                      className="text-xs bg-gray-900/50 rounded p-2 mb-1"
                    >
                      <span className="text-blue-400 font-medium">
                        {source.title}
                      </span>
                      {/* El % de similitud indica qué tan relevante fue este chunk */}
                      <span className="text-gray-500 ml-2">
                        ({(source.similarity * 100).toFixed(0)}% similar)
                      </span>
                      <p className="text-gray-400 mt-1">{source.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Indicador de carga (typing animation) */}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-gray-800 rounded-2xl px-4 py-3">
              <div className="flex space-x-1">
                <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" />
                <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce [animation-delay:0.1s]" />
                <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce [animation-delay:0.2s]" />
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input de pregunta */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-gray-800 p-4 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Escribe tu pregunta..."
          className="flex-1 px-4 py-2 bg-gray-800 border border-gray-700 rounded-xl text-sm focus:outline-none focus:border-blue-500"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 rounded-xl text-sm font-medium transition-colors"
        >
          Enviar
        </button>
      </form>
    </div>
  );
}
