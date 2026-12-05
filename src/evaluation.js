
// Evaluation framework for Curio recommendation strategies.

function calculateJudgedMetrics(recommendations, feedback, candidates, k = 5) {
  if (!Number.isInteger(k) || k <= 0) {
    throw new Error("K must be a positive integer.");
  }

  const judged = candidates.filter(
    article => feedback[article.url] !== undefined
  );

  const relevant = judged.filter(
    article => feedback[article.url]?.relevant === true
  );

  const topJudged = recommendations
    .slice(0, k)
    .filter(article => feedback[article.url] !== undefined);

  const relevantTop = topJudged.filter(
    article => feedback[article.url].relevant === true
  );

  return {
    precision: topJudged.length
      ? Number((relevantTop.length / topJudged.length).toFixed(4))
      : null,

    recall: relevant.length
      ? Number((relevantTop.length / relevant.length).toFixed(4))
      : null,

    ratedInTopK: topJudged.length,
    relevantInTopK: relevantTop.length,
    totalRelevant: relevant.length,
    coverage: Number((topJudged.length / k).toFixed(4))
  };
}


// Deterministically split feedback while preserving relevance classes.
function splitFeedback(feedback, trainingRatio = 0.7) {
  if (
    !Number.isFinite(trainingRatio) ||
    trainingRatio <= 0 ||
    trainingRatio >= 1
  ) {
    throw new Error("Training ratio must be between 0 and 1.");
  }

  const training = {};
  const test = {};

  const groups = {
    relevant: [],
    notRelevant: []
  };

  for (const [url, judgment] of Object.entries(feedback || {})) {
    if (typeof judgment?.relevant !== "boolean") continue;

    const group = judgment.relevant ? "relevant" : "notRelevant";
    groups[group].push([url, judgment]);
  }

  for (const entries of Object.values(groups)) {
    entries.sort(([a], [b]) => a.localeCompare(b));

    const trainingCount = entries.length > 1
      ? Math.min(
          entries.length - 1,
          Math.max(1, Math.round(entries.length * trainingRatio))
        )
      : entries.length;

    entries.forEach(([url, judgment], index) => {
      if (index < trainingCount) {
        training[url] = judgment;
      } else {
        test[url] = judgment;
      }
    });
  }

  return { training, test };
}


// Create reproducible stratified folds for cross-validation.
function createStratifiedFolds(feedback, foldCount = 5, seed = 42) {
  if (!Number.isInteger(foldCount) || foldCount < 2) {
    throw new Error("Fold count must be at least 2.");
  }

  const groups = [[], []];

  for (const [url, judgment] of Object.entries(feedback || {})) {
    if (typeof judgment?.relevant !== "boolean") continue;

    groups[judgment.relevant ? 1 : 0].push([url, judgment]);
  }

  // Cross-validation requires at least one example of each class
  // in every test fold. Skip evaluation if the data is insufficient.
  // This must never prevent recommendations from loading.
  if (groups.some(group => group.length < foldCount)) {
    console.warn(
      `Skipping ${foldCount}-fold evaluation: at least ${foldCount} relevant ` +
      "and not-relevant judgments are required."
    );

    return [];
  }

  let state = seed >>> 0;

  function random() {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  }

  const folds = Array.from({ length: foldCount }, () => ({}));

  for (const group of groups) {
    const shuffled = [...group];

    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    shuffled.forEach(([url, judgment], index) => {
      folds[index % foldCount][url] = judgment;
    });
  }

  return folds.map((test, index) => {
    const training = {};

    for (let foldIndex = 0; foldIndex < folds.length; foldIndex++) {
      if (foldIndex === index) continue;
      Object.assign(training, folds[foldIndex]);
    }

    return { training, test };
  });
}


// Measure ranking latency after warm-up runs.
async function benchmarkRanking(rankFunction, warmups = 3, runs = 10) {
  if (!Number.isInteger(warmups) || warmups < 0) {
    throw new Error("Warmup count must be a non-negative integer.");
  }

  if (!Number.isInteger(runs) || runs < 1) {
    throw new Error("Benchmark runs must be at least 1.");
  }

  let ranked;

  for (let i = 0; i < warmups; i++) {
    ranked = await rankFunction();
  }

  const timings = [];

  for (let i = 0; i < runs; i++) {
    const started = performance.now();
    ranked = await rankFunction();
    timings.push(performance.now() - started);
  }

  const sorted = [...timings].sort((a, b) => a - b);
  const average = timings.reduce((sum, value) => sum + value, 0) / runs;
  const middle = Math.floor(runs / 2);

  const median = runs % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;

  return {
    ranked,
    averageMs: Number(average.toFixed(2)),
    medianMs: Number(median.toFixed(2)),
    runs,
    warmups
  };
}


// Aggregate fold metrics without treating undefined precision as zero.
function aggregateFoldReports(foldReports) {
  const names = [...new Set(foldReports.flatMap(
    report => report.map(item => item.name)
  ))];

  return names.map(name => {
    const entries = foldReports.flatMap(
      report => report.filter(item => item.name === name)
    );

    const mean = values => values.length
      ? Number((
          values.reduce((sum, value) => sum + value, 0) /
          values.length
        ).toFixed(4))
      : null;

    const ratedInTopK = entries.reduce(
      (sum, item) => sum + item.ratedInTopK, 0
    );

    const relevantInTopK = entries.reduce(
      (sum, item) => sum + item.relevantInTopK, 0
    );

    const totalRelevant = entries.reduce(
      (sum, item) => sum + item.totalRelevant, 0
    );

    const definedPrecision = entries
      .map(item => item.precision)
      .filter(value => value !== null);

    const definedRecall = entries
      .map(item => item.recall)
      .filter(value => value !== null);

    return {
      name,

      macroPrecision: mean(definedPrecision),
      macroRecall: mean(definedRecall),

      pooledPrecision: ratedInTopK
        ? Number((relevantInTopK / ratedInTopK).toFixed(4))
        : null,

      pooledRecall: totalRelevant
        ? Number((relevantInTopK / totalRelevant).toFixed(4))
        : null,

      ratedInTopK,
      relevantInTopK,
      totalRelevant,

      coverage: mean(entries.map(item => item.coverage)),
      latencyMs: mean(entries.map(item => item.latencyMs)),

      medianLatencyMs: mean(
        entries.map(item => item.medianLatencyMs).filter(Number.isFinite)
      ),

      evaluatedFolds: definedPrecision.length,
      totalFolds: entries.length
    };
  });
}


function buildExperimentReport(results, feedback, candidates, k = 5) {
  return Object.entries(results).map(([name, result]) => ({
    name,

    ...calculateJudgedMetrics(
      result.ranked,
      feedback,
      candidates,
      k
    ),

    latencyMs: Number(result.latencyMs.toFixed(2)),
    medianLatencyMs: Number(result.medianLatencyMs.toFixed(2))
  }));
}


window.CurioEvaluation = {
  splitFeedback,
  createStratifiedFolds,
  calculateJudgedMetrics,
  buildExperimentReport,
  aggregateFoldReports,
  benchmarkRanking
};
