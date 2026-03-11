/**
 * =============================================================================
 * PÁGINA PRINCIPAL - Layout de la aplicación RAG (Slide 15)
 * =============================================================================
 *
 * La UI tiene dos zonas principales:
 *
 * ┌──────────────────────────────────────────────────────┐
 * │  RAG Demo - Retrieval-Augmented Generation           │
 * ├──────────────┬───────────────────────────────────────┤
 * │              │                                       │
 * │  SIDEBAR     │          CHAT                         │
 * │  (w-80)      │          (flex-1)                     │
 * │              │                                       │
 * │ ┌──────────┐ │  Pregunta sobre tus documentos        │
 * │ │ Ingestar │ │                                       │
 * │ │documento │ │  [Mensajes de usuario y asistente]    │
 * │ └──────────┘ │                                       │
 * │              │                                       │
 * │ ┌──────────┐ │                                       │
 * │ │Documentos│ │  ┌──────────────────────────────────┐ │
 * │ │ listados │ │  │ Escribe tu pregunta...    [Enviar]│ │
 * │ └──────────┘ │  └──────────────────────────────────┘ │
 * └──────────────┴───────────────────────────────────────┘
 *
 * Sidebar izquierdo: Ingesta y lista de documentos (Flujo 1)
 * Panel principal:   Chat con el RAG (Flujos 2 y 3)
 *
 * El `refreshKey` es un truco simple para refrescar la lista de documentos
 * cada vez que se ingesta uno nuevo: al incrementar el key, React re-renderiza
 * el componente DocumentList que vuelve a hacer fetch de los documentos.
 *
 * =============================================================================
 */

"use client";

import { useState } from "react";
import ChatInterface from "@/components/ChatInterface";
import DocumentUploader from "@/components/DocumentUploader";
import DocumentList from "@/components/DocumentList";

export default function Home() {
  // Incrementamos refreshKey cada vez que se agrega un documento
  // para que DocumentList se re-renderice y muestre el nuevo documento
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <main className="h-screen flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4">
        <h1 className="text-xl font-bold">
          RAG Demo{" "}
          <span className="text-blue-500 font-normal text-sm ml-2">
            Retrieval-Augmented Generation
          </span>
        </h1>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar izquierdo: Ingesta de documentos (Flujo 1) */}
        <aside className="w-80 border-r border-gray-800 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-gray-800">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
              Ingestar documento
            </h2>
            {/* Al agregar un documento, incrementamos refreshKey para actualizar la lista */}
            <DocumentUploader
              onDocumentAdded={() => setRefreshKey((k) => k + 1)}
            />
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
              Documentos ({refreshKey >= 0 ? "" : ""})
            </h2>
            {/* refreshKey cambia → useEffect se re-ejecuta → fetch nuevos docs */}
            <DocumentList
              refreshKey={refreshKey}
              onDocumentDeleted={() => setRefreshKey((k) => k + 1)}
            />
          </div>
        </aside>

        {/* Panel principal: Chat con RAG (Flujos 2 y 3) */}
        <section className="flex-1 flex flex-col">
          <ChatInterface />
        </section>
      </div>
    </main>
  );
}
