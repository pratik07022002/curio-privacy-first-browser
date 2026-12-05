
# Curio System Architecture

## 1. Overview

Curio is a privacy-first browser extension that learns from a user's reading activity and builds a local interest profile. It uses semantic and keyword-based recommendations to help users discover relevant articles.

## 2. System Architecture

```mermaid
flowchart TD
    A[Web Pages] --> B[Content Script]
    B --> C[Background Service Worker]
    C --> D[Reading Activity and Interest Profile]
    D --> E[(Chrome Local Storage)]
    E --> F[User Interest Profile]
    F --> G[Local Semantic Model]
    H[RSS Feeds] --> I[Article Collection]
    I --> J[Article Embeddings]
    G --> K[Hybrid Recommendation Engine]
    J --> K
    F --> K
    K --> L[Diversity-aware Reranking]
    L --> M[Curio New Tab Dashboard]
    M --> N[User Relevance Feedback]
    N --> O[Recommendation Evaluation]
```

## 3. Reading Activity and Interest Profiling

The content script collects reading activity, including page title, URL, domain, dwell time, and scroll depth. The background service worker processes this information and updates the user's interest profile.

## 4. Local Semantic AI Pipeline

Curio uses the all-MiniLM-L6-v2 model through Transformers.js and ONNX Runtime Web. The model generates 384-dimensional embeddings locally in the browser.

Model assets and ONNX Runtime files are packaged with the extension. Remote model loading is disabled.

## 5. Hybrid Recommendation Engine

The recommendation engine combines:
- Keyword relevance
- Semantic similarity
- User feedback

The hybrid ranking strategies allow keyword-only, semantic-only, and feedback-aware comparisons.

## 6. Diversity-aware Reranking

The diversity stage reduces repetitive recommendations using publisher and topic diversity signals while retaining a relevance threshold.

## 7. RSS Article Collection

Curio retrieves articles from configured public RSS feeds. These requests require network access; therefore, Curio is local-first rather than completely offline.

## 8. Evaluation

The evaluation module measures recommendation quality using Precision@K, Recall@K, and coverage. It supports stratified cross-validation to compare recommendation strategies.

## 9. Storage and Privacy

Reading activity and interest data are stored locally using browser storage and IndexedDB. Semantic embeddings are cached locally. The extension does not require a remote user-profile server.

## 10. Main Components

- `src/content.js` — reading activity collection
- `src/background.js` — background processing and storage
- `src/intelligence.js` — keyword extraction and interest profiling
- `src/semantic.js` — local semantic embedding generation
- `src/embedding-cache.js` — embedding cache
- `src/hybrid-recommender.js` — hybrid ranking and diversity
- `src/rss.js` — RSS feed retrieval
- `src/evaluation.js` — recommendation evaluation
- `src/newtab.js` — dashboard interface
- `dist/semantic.bundle.js` — bundled semantic model integration
- `models/` and `vendor/` — local model and runtime assets
