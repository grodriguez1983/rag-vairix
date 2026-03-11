/**
 * =============================================================================
 * DOCUMENT UPLOADER - Ingesta de documentos (Flujo 1, Slide 14)
 * =============================================================================
 *
 * Este componente permite al usuario cargar documentos al sistema RAG.
 * Soporta dos modos de entrada:
 *
 * 1. ARCHIVO: Subir un PDF o TXT (multipart/form-data)
 * 2. TEXTO:   Pegar contenido directamente (JSON)
 *
 * Al enviar, el documento pasa por el pipeline de ingesta:
 *   Documento → Chunking → Embedding → SQLite
 *
 * El componente muestra cuántos chunks se crearon al finalizar.
 * Ejemplo: un texto de 2500 caracteres genera ~5 chunks de ~500 chars.
 *
 * =============================================================================
 */

"use client";

import { useState, useRef } from "react";

interface Props {
  /** Callback que se ejecuta al ingestar un documento exitosamente */
  onDocumentAdded: () => void;
}

type Mode = "text" | "file";

export default function DocumentUploader({ onDocumentAdded }: Props) {
  const [mode, setMode] = useState<Mode>("file");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canSubmit =
    mode === "text" ? content.trim().length > 0 : file !== null;

  /**
   * Envía el documento al endpoint /api/ingest.
   * El formato de envío depende del modo:
   * - Archivo → multipart/form-data (el browser maneja el Content-Type)
   * - Texto   → application/json con { content, title }
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    setStatus("Procesando documento...");

    try {
      let res: Response;

      if (mode === "file" && file) {
        // Modo archivo: enviamos como FormData (multipart)
        const formData = new FormData();
        formData.append("file", file);
        res = await fetch("/api/ingest", {
          method: "POST",
          body: formData,
        });
      } else {
        // Modo texto: enviamos como JSON
        res = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, title: title || undefined }),
        });
      }

      const data = await res.json();

      if (data.success) {
        setStatus(`${data.chunksCreated} chunks creados`);
        setTitle("");
        setContent("");
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        // Notificamos al padre para que refresque la lista de documentos
        onDocumentAdded();
      } else {
        setStatus(`Error: ${data.error}`);
      }
    } catch {
      setStatus("Error de conexión");
    } finally {
      setLoading(false);
      setTimeout(() => setStatus(""), 3000);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {/* Toggle para alternar entre modo Archivo y modo Texto */}
      <div className="flex rounded-lg overflow-hidden border border-gray-700">
        <button
          type="button"
          onClick={() => setMode("file")}
          className={`flex-1 py-1.5 text-sm font-medium transition-colors ${
            mode === "file"
              ? "bg-blue-600 text-white"
              : "bg-gray-800 text-gray-400 hover:text-gray-200"
          }`}
        >
          Archivo
        </button>
        <button
          type="button"
          onClick={() => setMode("text")}
          className={`flex-1 py-1.5 text-sm font-medium transition-colors ${
            mode === "text"
              ? "bg-blue-600 text-white"
              : "bg-gray-800 text-gray-400 hover:text-gray-200"
          }`}
        >
          Texto
        </button>
      </div>

      {mode === "file" ? (
        /* Modo archivo: zona de drag & drop para PDF o TXT */
        <div>
          <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-gray-700 rounded-lg cursor-pointer hover:border-blue-500 transition-colors bg-gray-800/50">
            <div className="text-center">
              {file ? (
                <p className="text-sm text-blue-400 truncate max-w-[220px]">
                  {file.name}
                </p>
              ) : (
                <>
                  <p className="text-sm text-gray-400">
                    Click para seleccionar archivo
                  </p>
                  <p className="text-xs text-gray-600 mt-1">.pdf o .txt</p>
                </>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
      ) : (
        /* Modo texto: campos para pegar contenido directamente */
        <>
          <input
            type="text"
            placeholder="Título del documento (opcional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
          />
          <textarea
            placeholder="Pega aquí el contenido del documento..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={6}
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm resize-none focus:outline-none focus:border-blue-500"
          />
        </>
      )}

      <button
        type="submit"
        disabled={loading || !canSubmit}
        className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 rounded-lg text-sm font-medium transition-colors"
      >
        {loading ? "Procesando..." : "Ingestar documento"}
      </button>
      {status && (
        <p className="text-xs text-center text-green-400">{status}</p>
      )}
    </form>
  );
}
