// Evaluate recommendation relevance using Precision@K.

function calculatePrecisionAtK(recommendations, relevantUrls, k = 5) {
  if (!Number.isInteger(k) || k <= 0) {
    throw new Error("K must be a positive integer.");
  }

  const topRecommendations = recommendations.slice(0, k);
  const relevantSet = new Set(relevantUrls);

  const relevantCount = topRecommendations.filter(
    article => relevantSet.has(article.url)
  ).length;

  return Number(
    (relevantCount / k).toFixed(4)
  );
}

// Measure how many known relevant articles were recommended.
function calculateRecallAtK(recommendations, relevantUrls, k = 5) {
  if (!Number.isInteger(k) || k <= 0) {
    throw new Error("K must be a positive integer.");
  }

  const relevantSet = new Set(relevantUrls);

  if (relevantSet.size === 0) return 0;

  const topRecommendations = recommendations.slice(0, k);

  const relevantCount = topRecommendations.filter(
    article => relevantSet.has(article.url)
  ).length;

  return Number(
    (relevantCount / relevantSet.size).toFixed(4)
  );
}

// Compare personalized ranking with the original generic article order.
function compareRecommendationStrategies(
  articles,
  interestProfile,
  relevantUrls,
  rankFunction,
  k = 5
) {
  const baseline = articles.slice(0, k);
  const personalized = rankFunction(articles, interestProfile).slice(0, k);

  return {
    baselinePrecision: calculatePrecisionAtK(
      baseline, relevantUrls, k
    ),
    personalizedPrecision: calculatePrecisionAtK(
      personalized, relevantUrls, k
    ),
    baselineRecall: calculateRecallAtK(
      baseline, relevantUrls, k
    ),
    personalizedRecall: calculateRecallAtK(
      personalized, relevantUrls, k
    )
  };
}
