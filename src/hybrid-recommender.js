// Local hybrid recommendation engine.
// Combines MiniLM semantic similarity, keyword relevance,
// and explicit user feedback.

const HYBRID_WEIGHTS = {
  semantic: 0.55,
  keyword: 0.20,
  feedback: 0.25
};

const RANKING_MODES = {
  keyword: { semantic: 0, keyword: 1, feedback: 0 },
  semantic: { semantic: 1, keyword: 0, feedback: 0 },
  hybridNoFeedback: {
    semantic: 0.7333,
    keyword: 0.2667,
    feedback: 0
  },
  hybridFeedback: HYBRID_WEIGHTS
};

function normalizeEmbedding(vector) {
  const magnitude = Math.sqrt(
    vector.reduce((sum, value) => sum + value * value, 0)
  );

  return magnitude
    ? vector.map(value => value / magnitude)
    : vector;
}

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) {
    throw new Error("Invalid embedding dimensions.");
  }

  return a.reduce((sum, value, index) =>
    sum + value * b[index], 0);
}

async function buildUserEmbedding(profile) {
  const interests = profile
    .filter(item => item && item.term && Number(item.score) > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  if (!interests.length) {
    throw new Error("No valid interests available.");
  }

  const signature = JSON.stringify(
    interests.map(item => [
      item.term,
      Number(item.score)
    ])
  );

  const cached = await window.CurioEmbeddingCache
    .getCachedEmbedding("__user_profile__", signature);

  if (cached) {
    console.log("User profile embedding: cache hit");
    return cached;
  }

  console.log("User profile embedding: generating");

  const vectors = await Promise.all(
    interests.map(async interest => ({
      vector: await window.CurioAI.embed(interest.term),
      weight: Number(interest.score)
    }))
  );

  const combined = new Array(384).fill(0);
  const totalWeight = vectors.reduce(
    (sum, item) => sum + item.weight, 0
  );

  for (const item of vectors) {
    for (let i = 0; i < combined.length; i++) {
      combined[i] +=
        item.vector[i] * item.weight / totalWeight;
    }
  }

  const embedding = normalizeEmbedding(combined);

  await window.CurioEmbeddingCache.saveCachedEmbedding(
    "__user_profile__",
    signature,
    embedding
  );

  return embedding;
}

async function loadFeedbackVectors(feedback) {
  const entries = Object.entries(feedback || {});

  const vectors = await Promise.all(
    entries.map(async ([url, judgment]) => ({
      url,
      relevant: judgment.relevant === true,
      vector: await window.CurioEmbeddingCache.getEmbeddingByUrl(url)
    }))
  );

  return vectors.filter(item => item.vector);
}

function buildFeedbackStats(items) {
  if (!items.length) {
    return { sum: null, count: 0 };
  }

  const sum = new Array(items[0].vector.length).fill(0);

  for (const item of items) {
    for (let i = 0; i < sum.length; i++) {
      sum[i] += item.vector[i];
    }
  }

  return { sum, count: items.length };
}

function calculateFeedbackPreference(
  articleUrl,
  articleVector,
  feedbackVectors,
  feedbackStats
) {
  // Exclude the article's own rating from its ranking score.
  const ownJudgment = feedbackVectors.find(
    item => item.url === articleUrl
  );

  const positive = { ...feedbackStats.positive };
  const negative = { ...feedbackStats.negative };

  if (ownJudgment) {
    const target = ownJudgment.relevant ? positive : negative;

    if (target.count === 1) {
      target.sum = null;
      target.count = 0;
    } else {
      target.sum = target.sum.map(
        (value, index) => value - ownJudgment.vector[index]
      );
      target.count -= 1;
    }
  }

  if (!positive.count && !negative.count) return 0.5;

  const averageSimilarity = stats => {
    if (!stats.count || !stats.sum) return 0;

    let similarity = 0;

    for (let i = 0; i < articleVector.length; i++) {
      similarity += articleVector[i] * stats.sum[i];
    }

    return similarity / stats.count;
  };

  const contrast =
    averageSimilarity(positive) - averageSimilarity(negative);

  return Math.max(0, Math.min(1, 0.5 + 2.5 * contrast));
}

function rerankForDiversity(articles, limit = 5) {
  if (!articles.length) return [];

  const highestRelevance = Math.max(
    ...articles.map(article => article.relevanceScore || 0)
  );

  // Exclude candidates that are substantially less relevant
  // than the strongest unrated recommendation.
  const relevanceFloor = highestRelevance * 0.70;

  const remaining = articles.filter(
    article => (article.relevanceScore || 0) >= relevanceFloor
  );

  const selected = [];
  const publisherCounts = new Map();

  while (remaining.length && selected.length < limit) {
    let bestIndex = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const article = remaining[i];
      const relevance = article.relevanceScore || 0;
      const publisher = article.source || "Unknown";
      const publisherCount = publisherCounts.get(publisher) || 0;

      const publisherPenalty = publisherCount >= 2
        ? 0.20
        : publisherCount * 0.06;

      const topicOverlap = selected.length
        ? selected.reduce((total, chosen) => {
            const currentTopics = new Set(article.matchedTopics || []);
            const chosenTopics = new Set(chosen.matchedTopics || []);
            const intersection = [...currentTopics].filter(
              topic => chosenTopics.has(topic)
            ).length;
            const union = new Set([...currentTopics, ...chosenTopics]).size;

            return total + (union ? intersection / union : 0);
          }, 0) / selected.length
        : 0;

      const semanticSimilarity = selected.length && article.embedding
        ? Math.max(
            0,
            ...selected.map(chosen =>
              chosen.embedding
                ? cosineSimilarity(article.embedding, chosen.embedding)
                : 0
            )
          )
        : 0;

      const diversityScore =
        relevance -
        (0.15 * topicOverlap) -
        (0.20 * semanticSimilarity) -
        publisherPenalty;

      if (diversityScore > bestScore) {
        bestScore = diversityScore;
        bestIndex = i;
      }
    }

    const [chosen] = remaining.splice(bestIndex, 1);
    selected.push(chosen);

    const publisher = chosen.source || "Unknown";
    publisherCounts.set(
      publisher,
      (publisherCounts.get(publisher) || 0) + 1
    );
  }

  return selected;
}

async function rankArticlesHybrid(
  articles,
  profile,
  keywordRanker,
  feedback = {},
  mode = "hybridFeedback"
) {
  if (!Array.isArray(articles) || !Array.isArray(profile)) {
    return [];
  }

  const weights = RANKING_MODES[mode];

  if (!weights) {
    throw new Error(`Unknown ranking mode: ${mode}`);
  }

  const userVector = weights.semantic > 0
    ? await buildUserEmbedding(profile)
    : null;
  const feedbackVectors = weights.feedback > 0
    ? await loadFeedbackVectors(feedback)
    : [];

  if (weights.feedback > 0) {
    console.log("Feedback diagnostics:", {
      totalRatings: Object.keys(feedback || {}).length,
      loadedEmbeddings: feedbackVectors.length,
      positiveRatings: feedbackVectors.filter(item => item.relevant).length,
      negativeRatings: feedbackVectors.filter(item => !item.relevant).length
    });
  }

  const feedbackStats = {
    positive: buildFeedbackStats(
      feedbackVectors.filter(item => item.relevant)
    ),
    negative: buildFeedbackStats(
      feedbackVectors.filter(item => !item.relevant)
    )
  };

  const keywordResults = keywordRanker(articles, profile);

  const keywordMap = new Map(
    keywordResults.map(article => [article.url, article])
  );

  const keywordScores = new Map(
    keywordResults.map(article => [
      article.url,
      article.relevanceScore
    ])
  );

  const maxKeyword = Math.max(
    0,
    ...keywordScores.values()
  );

  const needsEmbedding =
    weights.semantic > 0 || weights.feedback > 0;

  const ranked = await Promise.all(
    articles.map(async article => {
      const cachedResult = needsEmbedding
        ? await window.CurioEmbeddingCache.getOrCreateArticleEmbedding(article)
        : null;

      const articleVector = cachedResult?.embedding || null;

      const similarity = weights.semantic > 0
        ? cosineSimilarity(userVector, articleVector)
        : 0;

      const semanticScore = Math.max(
        0, Math.min(1, similarity)
      );

      const rawKeyword = keywordScores.get(article.url) || 0;
      const keywordScore = maxKeyword
        ? rawKeyword / maxKeyword
        : 0;

      const feedbackScore = weights.feedback > 0
        ? calculateFeedbackPreference(
            article.url,
            articleVector,
            feedbackVectors,
            feedbackStats
          )
        : 0;

      const finalScore =
        weights.semantic * semanticScore +
        weights.keyword * keywordScore +
        weights.feedback * feedbackScore;

      return {
        ...article,
        relevanceScore: Number(finalScore.toFixed(4)),
        semanticScore: Number(semanticScore.toFixed(4)),
        keywordScore: Number(keywordScore.toFixed(4)),
        feedbackScore: Number(feedbackScore.toFixed(4)),
        matchedTopics:
          keywordMap.get(article.url)?.matchedTopics || [],
        embedding: articleVector
      };
    })
  );

  return ranked.sort(
    (a, b) => b.relevanceScore - a.relevanceScore
  );
}

window.CurioHybrid = {
  rankArticlesHybrid,
  rerankForDiversity
};
