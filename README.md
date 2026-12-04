# Curio — Privacy-First Intelligent Browser

Curio is a local-first Chrome extension that learns from reading behavior and recommends articles based on a user's evolving interests.

The project explores how browsing activity can support adaptive knowledge discovery while keeping personal reading data on the user's device.

## Key Features

- **Reading Activity Tracking:** Tracks page title, domain, reading duration, and scroll depth.
- **Content Extraction:** Prioritizes article and main content while filtering common page clutter.
- **Interest Profiling:** Extracts keywords and builds a weighted interest profile using reading duration and time decay.
- **Noise Reduction:** Filters common stop words and website-specific domain terms.
- **RSS Integration:** Fetches articles from configured public RSS feeds and caches them locally.
- **Personalized Recommendations:** Ranks articles using local keyword, phrase, and topic-alias matching.
- **User Feedback:** Allows users to mark recommendations as relevant or not relevant.
- **Recommendation Evaluation:** Implements Precision@K and Recall@K calculations using explicit relevance judgments.

## Architecture

```text
Web Pages
    |
    v
Content Script
    |
    | Reading activity and page text
    v
Background Service Worker
    |
    v
Keyword Extraction
    |
    v
Interest Profile
    |
    +----------------------+
    |                      |
    v                      v
Local Chrome Storage    RSS Feeds
                           |
                           v
                     Article Cache
                           |
                           v
                    Recommendation
                         Engine
                           |
                           v
                    Curio Dashboard
                           |
                           v
                    User Feedback
                           |
                           v
                    Evaluation Metrics


---

## Screenshots

### Curio Dashboard and Interest Profile

![Curio Dashboard](screenshots/curio-dashboard.png)

### Personalized Article Recommendations

![Curio Recommendations](screenshots/recommendations.png)

### Recommendation Evaluation

![Curio Evaluation Metrics](screenshots/evaluation-metrics.png)

