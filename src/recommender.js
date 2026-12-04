// Local content recommendation engine.
// Uses normalized keyword and phrase matching without cloud AI.

const TOPIC_ALIASES = {
  "machine learning": ["machine-learning", "ml"],
  "artificial intelligence": ["artificial-intelligence", "ai"],
  "deep learning": ["deep-learning"],
  "neural networks": ["neural-network"],
  "data science": ["data-science"],
  "web development": ["web-development"],
  "computer science": ["computer-science"],
  "natural language processing": ["nlp", "natural-language-processing"]
};

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function expandTopic(term) {
  const normalized = normalizeText(term);
  const aliases = TOPIC_ALIASES[normalized] || [];

  return [normalized, ...aliases.map(normalizeText)];
}

function rankArticles(articles, interestProfile) {
  if (!Array.isArray(articles) || !Array.isArray(interestProfile)) {
    return [];
  }

  const interests = interestProfile
    .filter(item => item && item.term)
    .map(item => ({
      term: item.term.toLowerCase(),
      score: Number(item.score) || 0,
      variants: expandTopic(item.term)
    }));

  const maxInterest = Math.max(
    0,
    ...interests.map(item => item.score)
  );

  return articles
    .map(article => {
      const text = normalizeText(
        `${article.title || ""} ${article.description || ""}`
      );

      let score = 0;
      const matchedTopics = [];

      for (const interest of interests) {
        const matched = interest.variants.some(variant =>
          variant && text.includes(variant)
        );

        if (matched) {
          score += maxInterest > 0
            ? interest.score / maxInterest
            : 0;

          matchedTopics.push(interest.term);
        }
      }

      return {
        ...article,
        relevanceScore: Number(score.toFixed(4)),
        matchedTopics: [...new Set(matchedTopics)]
      };
    })
    .filter(article => article.relevanceScore > 0)
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
}
