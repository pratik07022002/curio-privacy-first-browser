# Curio System Architecture

## 1. Overview

Curio is a local-first Chrome extension that analyzes reading behavior, builds an evolving interest profile, and recommends relevant articles.

## 2. System Architecture

```mermaid
flowchart TD
    A[Web Pages] --> B[Content Script]

    B --> C{Tracking Enabled?}
    C -->|No| D[No Content Extraction]
    C -->|Yes| E[Extract Reading Activity]

    E --> F[Background Service Worker]
    F --> G[Keyword Extraction]
    G --> H[Domain-based Filtering]
    H --> I[Interest Profile Builder]

    I --> J[(Chrome Local Storage)]
    J --> K[Curio Dashboard]

    L[Public RSS Feeds] --> M[RSS Fetcher]
    M --> N[Article Cache]
    N --> O[Recommendation Engine]

    J --> O
    O --> K

    K --> P[User Relevance Feedback]
    P --> Q[Evaluation Module]
    Q --> R[Precision@K and Recall@K]
    R --> K
