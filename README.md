# RAG Demo - Vairix

Aplicación de **Retrieval-Augmented Generation** construida con Next.js 14 para demostrar cómo funciona RAG en la práctica.

## Qué hace

1. **Ingesta documentos** de texto, los divide en chunks y genera embeddings
2. **Busca contexto relevante** usando similitud coseno entre embeddings
3. **Genera respuestas** con GPT-4o-mini usando el contexto encontrado

## Stack

- **Next.js 14** (App Router + TypeScript)
- **@xenova/transformers** - Embeddings locales con `all-MiniLM-L6-v2` (384 dims)
- **better-sqlite3** - Almacenamiento de documentos y embeddings
- **OpenAI API** (gpt-4o-mini) - Generación de respuestas
- **Tailwind CSS** - UI

## Requisitos

- Node.js 18+
- OpenAI API key

## Instalación

```bash
npm install
cp .env.local.example .env.local
# Edita .env.local con tu API key de OpenAI
npm run dev
```

## Variables de entorno

```
OPENAI_API_KEY=sk-...
```

## Uso

1. Abre `http://localhost:3000`
2. En el panel izquierdo, pega texto y dale a "Ingestar documento"
3. En el chat de la derecha, haz preguntas sobre los documentos
4. La respuesta incluye las fuentes utilizadas con su porcentaje de similitud

## Notas

- El modelo de embeddings se descarga la primera vez (~25MB), luego queda en caché
- La base de datos `rag.db` se crea automáticamente en la raíz del proyecto
