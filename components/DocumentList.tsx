/**
 * =============================================================================
 * DOCUMENT LIST - Lista de documentos ingresados
 * =============================================================================
 *
 * Muestra los documentos que han sido procesados e ingresados al vector store.
 * Agrupa los chunks por título de documento y muestra la cantidad de chunks.
 * Permite eliminar documentos individuales.
 *
 * Se refresca automáticamente cuando cambia `refreshKey`
 * (que se incrementa cada vez que se ingesta o elimina un documento).
 *
 * =============================================================================
 */

"use client";

import { useEffect, useState } from "react";

interface Document {
  id: number;
  content: string;
  metadata: { title?: string };
  created_at: string;
}

interface Props {
  /** Se incrementa cuando se agrega/elimina un documento, disparando un re-fetch */
  refreshKey: number;
  /** Callback para notificar al padre que se eliminó un documento */
  onDocumentDeleted: () => void;
}

export default function DocumentList({ refreshKey, onDocumentDeleted }: Props) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Cada vez que refreshKey cambia, volvemos a cargar los documentos
  useEffect(() => {
    fetch("/api/documents")
      .then((res) => res.json())
      .then((data) => setDocuments(data.documents || []))
      .catch(() => setDocuments([]));
  }, [refreshKey]);

  // Agrupamos chunks por título de documento.
  // Un documento de 2500 chars puede generar 5 chunks, pero en la UI
  // queremos mostrar "1 documento con 5 chunks", no 5 entradas separadas.
  const uniqueTitles = new Map<string, { count: number; date: string }>();
  documents.forEach((doc) => {
    const title = doc.metadata?.title || "Sin título";
    const existing = uniqueTitles.get(title);
    if (existing) {
      existing.count++;
    } else {
      uniqueTitles.set(title, { count: 1, date: doc.created_at });
    }
  });

  /**
   * Elimina todos los chunks de un documento por título.
   * Llama a DELETE /api/documents con el título del documento.
   */
  const handleDelete = async (title: string) => {
    if (!confirm(`¿Eliminar "${title}" y todos sus chunks?`)) return;

    setDeleting(title);
    try {
      const res = await fetch("/api/documents", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      if (data.success) {
        onDocumentDeleted();
      }
    } catch {
      // silenciar error
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-2">
      {uniqueTitles.size === 0 ? (
        <p className="text-gray-500 text-sm text-center py-4">
          No hay documentos aún
        </p>
      ) : (
        Array.from(uniqueTitles.entries()).map(([title, info]) => (
          <div
            key={title}
            className="group p-3 bg-gray-800/50 rounded-lg border border-gray-700/50"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{title}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {info.count} chunk{info.count > 1 ? "s" : ""}
                </p>
              </div>
              <button
                onClick={() => handleDelete(title)}
                disabled={deleting === title}
                className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-gray-500 hover:text-red-400 disabled:text-gray-600 p-1 rounded"
                title="Eliminar documento"
              >
                {deleting === title ? (
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
