/**
 * =============================================================================
 * ROOT LAYOUT - Layout raíz de Next.js
 * =============================================================================
 *
 * Configuración base de la aplicación:
 * - Idioma: español (lang="es")
 * - Estilos globales: Tailwind CSS con tema oscuro (bg-gray-950)
 * - Metadata: título y descripción para SEO
 *
 * =============================================================================
 */

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RAG Demo - Vairix",
  description: "Retrieval-Augmented Generation Demo",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
