const STOP_WORDS = new Set([
  "about", "after", "again", "also", "because", "been",
  "before", "being", "between", "could", "does", "doing",
  "during", "each", "from", "have", "having", "into",
  "more", "most", "other", "over", "same", "some",
  "such", "than", "that", "their", "them", "then",
  "there", "these", "they", "this", "those", "through",
  "under", "very", "what", "when", "where", "which",
  "while", "will", "with", "would", "your", "were",
  "the", "and", "for", "are", "was", "you", "not",
  "but", "can", "has", "had", "its", "our", "out",
  "how", "why", "who", "all", "any", "use", "used",
  "using", "one", "two", "new", "get", "may", "like",
  "report", "reports", "comments", "comment", "premium",
  "subscribe", "subscription", "advertisement", "advertising",
  "cookie", "cookies", "privacy", "terms", "menu", "login",
  "signup", "sign", "account", "share", "search", "home",
  "click", "button", "continue", "next", "previous",
  "read", "more", "free", "buy", "watch", "listen",
  "download", "open", "close", "back", "top", "now",
  "off", "online", "official", "website", "page",
  "article", "articles", "content", "information",
  "introduction", "overview", "guide", "guides",
  "explained", "understanding", "learn", "learned",
  "explore", "exploring", "discover", "discovered",
  "research", "readers", "reader", "latest"
]);

function tokenize(text, excludedTerms = []) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(word =>
      word.length > 2 &&
      !STOP_WORDS.has(word) &&
      !excludedTerms.has(word) &&
      !/^\d+$/.test(word)
    );
}

function extractKeywords(text, previousEvents = [], excludedTerms = new Set()) {
  const words = tokenize(text, excludedTerms);

  if (words.length === 0) return [];

  const termCounts = {};

  words.forEach(word => {
    termCounts[word] = (termCounts[word] || 0) + 1;
  });

  const documentFrequency = {};

  previousEvents.forEach(event => {
    const uniqueTerms = new Set(
      (event.keywords || []).map(item => item.term)
    );

    uniqueTerms.forEach(term => {
      documentFrequency[term] =
        (documentFrequency[term] || 0) + 1;
    });
  });

  const totalDocuments = previousEvents.length + 1;

  return Object.entries(termCounts)
    .map(([term, count]) => {
      const tf = count / words.length;
      const df = documentFrequency[term] || 0;

      const idf =
        Math.log((totalDocuments + 1) / (df + 1)) + 1;

      return {
        term,
        score: Number((tf * idf).toFixed(5))
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

// Build a weighted interest profile from reading history.
function buildInterestProfile(events, halfLifeDays = 30) {
  const topicScores = {};
  const now = Date.now();
  const halfLifeMs = halfLifeDays * 24 * 60 * 60 * 1000;

  events.forEach(event => {
    const ageMs = Math.max(0, now - event.recordedAt);
    const decay = Math.pow(0.5, ageMs / halfLifeMs);

    // Longer reading sessions contribute more, with a capped bonus.
    const readingWeight = 1 + Math.min(
      Math.max(event.dwellSeconds || 0, 0) / 60,
      4
    );

    (event.keywords || []).forEach(keyword => {
      const term = keyword.term;
      if (!term || STOP_WORDS.has(term)) return;

      const score = keyword.score || 0;
      topicScores[term] = (topicScores[term] || 0) +
        score * readingWeight * decay;
    });
  });

  return Object.entries(topicScores)
    .map(([term, score]) => ({
      term,
      score: Number(score.toFixed(5))
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
}
