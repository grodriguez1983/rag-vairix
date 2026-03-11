/**
 * =============================================================================
 * NEXT.JS CONFIG - Configuración especial para RAG
 * =============================================================================
 *
 * Este proyecto usa librerías nativas de Node.js (better-sqlite3, onnxruntime)
 * que no pueden ser bundleadas por Webpack. Necesitamos configuración especial:
 *
 * 1. webpack.externals: Le dice a Webpack que NO intente empaquetar estas librerías.
 *    better-sqlite3 es un módulo nativo C++ y onnxruntime es el runtime de ML.
 *
 * 2. webpack.resolve.alias: Deshabilita `sharp` (procesamiento de imágenes) y
 *    `onnxruntime-node` del bundling para evitar errores de compilación.
 *
 * 3. serverComponentsExternalPackages: Lista de paquetes que deben ejecutarse
 *    en Node.js en lugar de ser bundleados. Esencial para:
 *    - better-sqlite3: Driver nativo de SQLite
 *    - @xenova/transformers: Modelo de embeddings
 *    - onnxruntime-node: Runtime para ejecutar el modelo de ML
 *    - pdf-parse / pdfjs-dist: Extracción de texto de PDFs
 *
 * =============================================================================
 */

/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    config.externals = [
      ...(config.externals || []),
      { "better-sqlite3": "commonjs better-sqlite3" },
      { "onnxruntime-node": "commonjs onnxruntime-node" },
    ];
    config.resolve.alias = {
      ...config.resolve.alias,
      sharp$: false,
      "onnxruntime-node$": false,
    };
    return config;
  },
  experimental: {
    serverComponentsExternalPackages: ["better-sqlite3", "@xenova/transformers", "onnxruntime-node", "pdf-parse", "pdfjs-dist"],
  },
};

module.exports = nextConfig;
