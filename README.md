# Curio — Privacy-First Intelligent Browser

Curio is a local-first Chrome extension that learns from reading behavior and recommends relevant articles based on a user's evolving interests.

The project explores how browsing activity can support adaptive knowledge discovery while keeping personal reading data and AI-based personalization on the user's device.

## Key Features

### 1. Reading Activity Tracking
- Tracks page title, domain, reading duration, and maximum scroll depth.
- Allows users to enable or disable activity tracking.
- Stores reading activity locally using Chrome storage.

### 2. Interest Profiling
- Extracts keywords from reading activity.
- Builds a weighted interest profile.
- Uses reading duration and time decay to reflect evolving interests.
- Filters common stop words and website-specific domain terms.

### 3. Local Semantic AI
- Uses the `all-MiniLM-L6-v2` sentence embedding model.
- Runs inference locally through Transformers.js and ONNX Runtime Web.
- Uses quantized Q4 model inference.
- Generates 384-dimensional text embeddings.
- Uses mean pooling and normalized embeddings.
- Disables remote model loading and uses packaged model and runtime assets.

### 4. Embedding Cache
- Stores article embeddings in IndexedDB.
- Uses an in-memory cache for faster access.
- Reuses embeddings when article content has not changed.
- Builds a weighted user-interest embedding from the interest profile.

### 5. Hybrid Recommendation Engine
Combines three signals:

- **Semantic similarity:** Measures similarity between user interests and article embeddings.
- **Keyword relevance:** Matches interests against article titles and descriptions using keyword, phrase, and topic-alias matching.
- **User feedback:** Uses positive and negative article judgments to personalize ranking.

The default hybrid ranking weights are:

| Signal | Weight |
|---|---:|
| Semantic similarity | 0.55 |
| Keyword relevance | 0.20 |
| User feedback | 0.25 |

Curio also supports keyword-only, semantic-only, and hybrid-without-feedback ranking modes.

### 6. Diversity-aware Recommendations
- Applies a relevance threshold before selecting recommendations.
- Penalizes repeated publishers.
- Reduces overlap between recommended topics.
- Uses semantic similarity to discourage overly similar recommendations.

### 7. RSS Integration
Fetches articles from configured public RSS feeds:

- Nature Biotechnology
- IEEE Spectrum
- NASA

Articles are parsed, cleaned, deduplicated, and cached locally. RSS retrieval requires network access.

### 8. User Feedback
- Allows users to mark articles as relevant or not relevant.
- Uses available feedback embeddings to influence recommendation scores.
- Excludes an article's own judgment when calculating its feedback preference.

### 9. Recommendation Evaluation
Curio includes an evaluation framework supporting:

- Precision@K
- Recall@K
- Recommendation coverage
- Five-fold stratified cross-validation
- Keyword-only, semantic-only, and hybrid strategy comparisons
- Warm-up runs, average latency, and median latency
- Macro and pooled evaluation metrics

## Technology Stack

| Component | Technology |
|---|---|
| Browser extension | Chrome Extension Manifest V3 |
| Programming language | JavaScript |
| Semantic model | all-MiniLM-L6-v2 |
| AI inference | Transformers.js |
| Model runtime | ONNX Runtime Web |
| Model execution | WebAssembly |
| Local activity storage | chrome.storage.local |
| Embedding storage | IndexedDB |
| Article sources | Public RSS feeds |
| Testing | Node.js and built-in assert |

## Architecture

```mermaid
flowchart TD
    A[Web Pages] --> B[Content Script]
    B --> C{Tracking Enabled?}
    C -->|No| D[Stop Activity Collection]
    C -->|Yes| E[Reading Activity]
    E --> F[Background Service Worker]
    F --> G[Keyword Extraction]
    G --> H[Interest Profile Builder]
    H --> I[(Chrome Local Storage)]

    I --> J[User Interest Profile]
    J --> K[Local MiniLM Model]
    K --> L[User Embedding]

    M[Public RSS Feeds] --> N[RSS Fetcher]
    N --> O[Article Parsing and Cleaning]
    O --> P[(Local Article Cache)]

    P --> Q[Recommendation Engine]
    L --> Q
    J --> Q

    Q --> R[Keyword Ranking]
    Q --> S[Semantic Ranking]
    Q --> T[Feedback Ranking]

    R --> U[Hybrid Scoring]
    S --> U
    T --> U

    U --> V[Diversity Reranking]
    V --> W[Curio Dashboard]
    W --> X[User Feedback]
    X --> Q

    W --> Y[Evaluation Framework]
    Y --> Z[Precision@K, Recall@K, Coverage and Latency]
