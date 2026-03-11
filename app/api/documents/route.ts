/**
 * =============================================================================
 * ENDPOINT DE DOCUMENTOS - Listar documentos ingresados
 * =============================================================================
 *
 * Endpoint auxiliar para la UI: devuelve la lista de todos los chunks
 * almacenados en la base de datos. Se usa para mostrar en el sidebar
 * qué documentos han sido ingresados y cuántos chunks tiene cada uno.
 *
 * GET /api/documents
 * Response: { "documents": [{ id, content, metadata, created_at }, ...] }
 *
 * =============================================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { getAllDocuments, deleteDocumentByTitle } from "@/lib/vectorStore";

export async function GET() {
  try {
    const documents = getAllDocuments();
    return NextResponse.json({ documents });
  } catch (error) {
    console.error("Error listando documentos:", error);
    return NextResponse.json(
      { error: "Error obteniendo documentos" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/documents
 * Body: { "title": "nombre del documento" }
 *
 * Elimina todos los chunks asociados a un documento por su título.
 */
export async function DELETE(req: NextRequest) {
  try {
    const { title } = await req.json();

    if (!title || typeof title !== "string") {
      return NextResponse.json(
        { error: "El campo 'title' es requerido" },
        { status: 400 }
      );
    }

    const deletedCount = deleteDocumentByTitle(title);
    return NextResponse.json({ success: true, deletedCount });
  } catch (error) {
    console.error("Error eliminando documento:", error);
    return NextResponse.json(
      { error: "Error eliminando documento" },
      { status: 500 }
    );
  }
}
