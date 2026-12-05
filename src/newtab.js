
const SETTINGS_KEY = "settings";
const EVENTS_KEY = "readingEvents";
const FEEDBACK_KEY = "articleFeedback";

const toggle = document.getElementById("tracking-toggle");
const statusText = document.getElementById("tracking-status");
const activityList = document.getElementById("activity-list");
const clearButton = document.getElementById("clear-button");
const resetLearningButton = document.getElementById("reset-learning-button");

async function loadDashboard() {
  const data = await chrome.storage.local.get([
    SETTINGS_KEY,
    EVENTS_KEY,
    "interestProfile"
  ]);

  const settings = data[SETTINGS_KEY] || { trackingEnabled: false };

  toggle.checked = Boolean(settings.trackingEnabled);
  updateStatus(toggle.checked);
  renderEvents(data[EVENTS_KEY] || []);
  renderInterestProfile(data.interestProfile || []);
}

function updateStatus(enabled) {
  statusText.textContent = enabled
    ? "Tracking is on. Page title, domain, reading time and scroll depth are stored locally."
    : "Tracking is off. Nothing new is being collected.";
}

function renderEvents(events) {
  activityList.replaceChildren();

  const recent = [...events].reverse().slice(0, 8);

  if (recent.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    const icon = document.createElement("div");
    icon.className = "empty-icon";
    icon.textContent = "↗";

    const title = document.createElement("h3");
    title.textContent = "Your reading journey starts here";

    const desc = document.createElement("p");
    desc.textContent =
      "Enable tracking, visit a few pages, and your local activity will appear here.";

    empty.append(icon, title, desc);
    activityList.append(empty);
    return;
  }

  for (const event of recent) {
    const card = document.createElement("article");
    card.className = "activity-card";

    const title = document.createElement("h3");
    title.textContent = event.title || event.domain || "Untitled page";

    const domain = document.createElement("p");
    domain.className = "domain";
    domain.textContent = event.domain || "";

    const meta = document.createElement("p");
    meta.className = "meta";
    meta.textContent =
      `${event.dwellSeconds ?? 0}s reading · ${event.maxScrollPercent ?? 0}% scroll`;

    card.append(title, domain, meta);
    activityList.append(card);
  }
}

toggle.addEventListener("change", async () => {
  const settings = { trackingEnabled: toggle.checked };

  await chrome.storage.local.set({
    [SETTINGS_KEY]: settings
  });

  updateStatus(toggle.checked);
});

resetLearningButton.addEventListener("click", async () => {
  const confirmed = confirm(
    "Reset learned preferences? Your reading history and article cache will remain."
  );

  if (!confirmed) return;

  try {
    await chrome.storage.local.set({
      [FEEDBACK_KEY]: {}
    });

    await window.CurioEmbeddingCache.deleteCachedEmbedding(
      "__user_profile__"
    );

    await loadDashboard();
    await loadRecommendations();

    console.log("Learned preferences reset successfully.");
  } catch (error) {
    console.error("Unable to reset learned preferences:", error);
  }
});

clearButton.addEventListener("click", async () => {
  await chrome.storage.local.set({
    [EVENTS_KEY]: [],
    interestProfile: [],
    [FEEDBACK_KEY]: {}
  });

  renderEvents([]);
  renderInterestProfile([]);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[EVENTS_KEY]) {
    renderEvents(changes[EVENTS_KEY].newValue || []);
  }
});

loadDashboard();


// Display the locally calculated interest profile.
function renderInterestProfile(profile) {
  const interestList = document.getElementById("interest-list");
  interestList.replaceChildren();

  if (!profile || profile.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-interest";
    empty.textContent =
      "Your interests will appear here as you explore.";

    interestList.append(empty);
    return;
  }

  const maxScore = Math.max(
    ...profile.map(item => item.score),
    0
  );

  profile.forEach(item => {
    const row = document.createElement("div");
    row.className = "interest-item";

    const details = document.createElement("div");
    details.className = "interest-details";

    const term = document.createElement("span");
    term.className = "interest-term";
    term.textContent = item.term;

    const score = document.createElement("span");
    score.className = "interest-score";
    score.textContent = item.score.toFixed(3);

    details.append(term, score);

    const track = document.createElement("div");
    track.className = "interest-bar-track";

    const bar = document.createElement("div");
    bar.className = "interest-bar";

    bar.style.width = maxScore > 0
      ? `${(item.score / maxScore) * 100}%`
      : "0%";

    track.append(bar);
    row.append(details, track);
    interestList.append(row);
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.interestProfile) {
    renderInterestProfile(
      changes.interestProfile.newValue || []
    );
  }
});


// Temporary local articles for testing the recommendation engine.
const SAMPLE_ARTICLES = [
  {
    title: "Introduction to Biotechnology",
    description: "Explore biotechnology, genetic engineering and biological research.",
    url: "https://www.nature.com/subjects/biotechnology",
    source: "Nature"
  },
  {
    title: "Understanding Vasculitis",
    description: "Learn about vasculitis, blood vessels and clinical research.",
    url: "https://www.nhlbi.nih.gov/health/vasculitis",
    source: "NHLBI"
  },
  {
    title: "Engineering and Emerging Technologies",
    description: "Discover engineering innovations and modern technology.",
    url: "https://spectrum.ieee.org/",
    source: "IEEE Spectrum"
  },
  {
    title: "The Science of Human Life",
    description: "Explore biology, human health and scientific discoveries.",
    url: "https://www.scientificamerican.com/",
    source: "Scientific American"
  },
  {
    title: "Exploring Astronomy",
    description: "Discover planets, stars and the science of the universe.",
    url: "https://science.nasa.gov/solar-system/",
    source: "NASA"
  },
  {
    title: "Movies and Entertainment",
    description: "Explore film culture, television and entertainment trends.",
    url: "https://www.bbc.com/culture",
    source: "BBC Culture"
  }
];


// Store article relevance judgments locally without losing rapid updates.
let feedbackSaveQueue = Promise.resolve();

function saveArticleFeedback(url, relevant) {
  feedbackSaveQueue = feedbackSaveQueue.then(async () => {
    const data = await chrome.storage.local.get(FEEDBACK_KEY);
    const feedback = data[FEEDBACK_KEY] || {};

    feedback[url] = {
      relevant,
      ratedAt: Date.now()
    };

    await chrome.storage.local.set({
      [FEEDBACK_KEY]: feedback
    });
  });

  return feedbackSaveQueue;
}


// Display five-fold evaluation results.
async function renderEvaluation() {
  const panel = document.getElementById("evaluation-metrics");
  const metrics = window.currentExperimentMetrics || [];
  const foldCount = window.currentExperimentFoldCount || 0;

  panel.replaceChildren();

  if (!metrics.length) {
    const summary = document.createElement("p");
    summary.textContent =
      "Five-fold evaluation is not available yet.";

    const note = document.createElement("p");
    note.textContent =
      "Collect at least five relevant and five not-relevant article ratings to enable cross-validation. Recommendations remain available.";

    panel.append(summary, note);
    return;
  }

  const summary = document.createElement("p");
  summary.textContent =
    `Cross-validation completed: ${foldCount} folds`;

  const heading = document.createElement("h3");
  heading.textContent =
    "Held-out Evaluation: Five Recommendation Strategies";

  const table = document.createElement("table");

  const rows = [
    [
      "Strategy",
      "Macro P@5",
      "Macro R@5",
      "Pooled P@5",
      "Pooled R@5",
      "Judged Top 5",
      "Relevant",
      "Coverage",
      "Evaluated Folds",
      "Average Latency (ms)",
      "Median Latency (ms)"
    ],
    ...metrics.map(item => [
      item.name,
      item.macroPrecision ?? "N/A",
      item.macroRecall ?? "N/A",
      item.pooledPrecision ?? "N/A",
      item.pooledRecall ?? "N/A",
      item.ratedInTopK,
      item.relevantInTopK,
      item.coverage,
      `${item.evaluatedFolds}/${item.totalFolds}`,
      item.latencyMs,
      item.medianLatencyMs
    ])
  ];

  rows.forEach((values, index) => {
    const row = document.createElement("tr");

    values.forEach(value => {
      const cell = document.createElement(
        index === 0 ? "th" : "td"
      );

      cell.textContent = String(value);
      row.append(cell);
    });

    table.append(row);
  });

  const note = document.createElement("p");
  note.textContent =
    "Training judgments are used for ranking. Held-out judgments are used exclusively for evaluation. Unrated articles are excluded from judged precision. Results are preliminary and depend on the size of the test set.";

  panel.append(summary, heading, table, note);
}


function renderRecommendations(articles) {
  const list = document.getElementById("recommendation-list");
  list.replaceChildren();

  if (!articles.length) {
    const empty = document.createElement("p");
    empty.className = "empty-recommendations";
    empty.textContent =
      "Explore a few more topics to receive personalized recommendations.";

    list.append(empty);
    return;
  }

  articles.slice(0, 5).forEach(article => {
    const card = document.createElement("article");
    card.className = "recommendation-card";

    const source = document.createElement("p");
    source.className = "recommendation-source";
    source.textContent = article.source;

    const title = document.createElement("h3");
    title.textContent = article.title;

    const description = document.createElement("p");
    description.className = "recommendation-summary";
    description.textContent = article.description;

    const topics = document.createElement("p");
    topics.className = "recommendation-topics";
    topics.textContent =
      "Related to: " + article.matchedTopics.join(", ");

    const link = document.createElement("a");
    link.href = article.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Read article →";

    const feedback = document.createElement("div");
    feedback.className = "article-feedback";

    const relevantButton = document.createElement("button");
    relevantButton.type = "button";

    const notRelevantButton = document.createElement("button");
    notRelevantButton.type = "button";

    const savedFeedback = window.currentFeedback?.[article.url];

    relevantButton.textContent =
      savedFeedback?.relevant === true
        ? "Marked relevant ✓"
        : "Relevant";

    notRelevantButton.textContent =
      savedFeedback?.relevant === false
        ? "Marked not relevant ✓"
        : "Not relevant";

    relevantButton.addEventListener("click", async () => {
      await saveArticleFeedback(article.url, true);

      relevantButton.textContent = "Marked relevant ✓";
      notRelevantButton.textContent = "Not relevant";

      await loadRecommendations();
    });

    notRelevantButton.addEventListener("click", async () => {
      await saveArticleFeedback(article.url, false);

      notRelevantButton.textContent = "Marked not relevant ✓";
      relevantButton.textContent = "Relevant";

      await loadRecommendations();
    });

    feedback.append(relevantButton, notRelevantButton);
    card.append(source, title, description, topics, feedback, link);
    list.append(card);
  });
}


async function loadRecommendations() {
  const list = document.getElementById("recommendation-list");

  list.textContent = "Discovering articles for you...";

  try {
    const data = await chrome.storage.local.get("interestProfile");
    const profile = data.interestProfile || [];

    if (profile.length === 0) {
      window.currentExperimentMetrics = [];
      window.currentExperimentFoldCount = 0;

      renderRecommendations([]);
      await renderEvaluation();
      return;
    }

    const result = await getRssArticles(RSS_FEEDS);

    console.log(
      result.fromCache
        ? "RSS cache hit: using locally cached articles."
        : "RSS cache miss: fetched fresh articles."
    );

    console.log("RSS articles fetched:", result.articles.length);
    console.log("Unavailable feeds:", result.failedFeeds);

    const feedbackData = await chrome.storage.local.get(FEEDBACK_KEY);
    const allFeedback = feedbackData[FEEDBACK_KEY] || {};

    window.currentFeedback = allFeedback;

    const feedbackSplit =
      window.CurioEvaluation.splitFeedback(allFeedback);

    const trainingFeedback = feedbackSplit.training;

    window.currentTestFeedback = feedbackSplit.test;
    window.currentTrainingFeedback = trainingFeedback;

    const learningIndicator =
      document.getElementById("learning-indicator");

    if (learningIndicator) {
      const ratedCount = Object.keys(allFeedback).length;

      learningIndicator.textContent =
        ratedCount === 0
          ? "Start rating articles to personalize your recommendations."
          : `Learning from your feedback: ${ratedCount} article${ratedCount === 1 ? "" : "s"} rated`;
    }

    window.currentCandidateArticles = result.articles;

    const keywordStart = performance.now();
    const keywordRanked = rankArticles(result.articles, profile);
    const keywordLatency = performance.now() - keywordStart;

    const hybridStart = performance.now();

    const ranked = await window.CurioHybrid.rankArticlesHybrid(
      result.articles,
      profile,
      rankArticles,
      allFeedback
    );

    const hybridLatency = performance.now() - hybridStart;

    // Run five-fold stratified cross-validation.
    const folds = window.CurioEvaluation.createStratifiedFolds(
      allFeedback,
      5,
      42
    );

    const foldReports = [];

    for (let index = 0; index < folds.length; index++) {
      const fold = folds[index];

      // Exclude training-rated articles, but retain held-out articles.
      const trainingRatedUrls = new Set(
        Object.keys(fold.training)
      );

      const eligibleCandidates = result.articles.filter(
        article => !trainingRatedUrls.has(article.url)
      );

      const foldResults = {};

      // Benchmark keyword-only ranking.
      const keywordBenchmark =
        await window.CurioEvaluation.benchmarkRanking(
          () => rankArticles(eligibleCandidates, profile)
        );

      foldResults["Keyword-only"] = {
        ranked: keywordBenchmark.ranked,
        latencyMs: keywordBenchmark.averageMs,
        medianLatencyMs: keywordBenchmark.medianMs
      };

      // Benchmark semantic-only and hybrid without feedback.
      for (const [name, mode] of [
        ["Semantic-only", "semantic"],
        ["Hybrid without feedback", "hybridNoFeedback"]
      ]) {
        const benchmark =
          await window.CurioEvaluation.benchmarkRanking(
            () => window.CurioHybrid.rankArticlesHybrid(
              eligibleCandidates,
              profile,
              rankArticles,
              {},
              mode
            )
          );

        foldResults[name] = {
          ranked: benchmark.ranked,
          latencyMs: benchmark.averageMs,
          medianLatencyMs: benchmark.medianMs
        };
      }

      // Benchmark hybrid ranking with training feedback.
      const hybridBenchmark =
        await window.CurioEvaluation.benchmarkRanking(
          () => window.CurioHybrid.rankArticlesHybrid(
            eligibleCandidates,
            profile,
            rankArticles,
            fold.training,
            "hybridFeedback"
          )
        );

      foldResults["Hybrid with training feedback"] = {
        ranked: hybridBenchmark.ranked,
        latencyMs: hybridBenchmark.averageMs,
        medianLatencyMs: hybridBenchmark.medianMs
      };

      // Benchmark the complete hybrid + diversity pipeline.
      const diversityBenchmark =
        await window.CurioEvaluation.benchmarkRanking(async () => {
          const baseRanked =
            await window.CurioHybrid.rankArticlesHybrid(
              eligibleCandidates,
              profile,
              rankArticles,
              fold.training,
              "hybridFeedback"
            );

          return window.CurioHybrid.rerankForDiversity(
            baseRanked,
            5
          );
        });

      foldResults["Hybrid + diversity"] = {
        ranked: diversityBenchmark.ranked,
        latencyMs: diversityBenchmark.averageMs,
        medianLatencyMs: diversityBenchmark.medianMs
      };

      console.log(`Benchmark results for fold ${index + 1}`, {
        keyword: keywordBenchmark,
        semantic: "measured",
        hybridWithoutFeedback: "measured",
        hybridWithFeedback: hybridBenchmark,
        hybridWithDiversity: diversityBenchmark
      });

      foldReports.push(
        window.CurioEvaluation.buildExperimentReport(
          foldResults,
          fold.test,
          result.articles,
          5
        )
      );

      console.log(
        `Cross-validation fold ${index + 1}/${folds.length} complete`,
        {
          trainingRatings: Object.keys(fold.training).length,
          testRatings: Object.keys(fold.test).length
        }
      );

      // Remove embeddings from every strategy after evaluation.
      for (const strategyResult of Object.values(foldResults)) {
        strategyResult.ranked.forEach(article => {
          delete article.embedding;
        });
      }
    }

    window.currentExperimentMetrics =
      window.CurioEvaluation.aggregateFoldReports(foldReports);

    window.currentExperimentFoldCount = folds.length;

    window.currentKeywordRecommendations = keywordRanked;
    window.currentRecommendations = ranked;

    window.recommendationTimings = {
      keywordMs: Number(keywordLatency.toFixed(2)),
      hybridMs: Number(hybridLatency.toFixed(2))
    };

    console.log("Recommendation performance:", {
      keywordRankingMs: window.recommendationTimings.keywordMs,
      hybridRankingMs: window.recommendationTimings.hybridMs,
      articlesProcessed: result.articles.length
    });

    console.log("Keyword baseline:", keywordRanked.length);
    console.log("Hybrid AI recommendations:", ranked.length);

    // Prioritize articles the user has not rated yet.
    const unratedRanked = ranked.filter(
      article => !Object.prototype.hasOwnProperty.call(
        allFeedback,
        article.url
      )
    );

    const diverseRecommendations =
      window.CurioHybrid.rerankForDiversity(unratedRanked, 5);

    // Remove internal embeddings after diversity selection.
    ranked.forEach(article => {
      delete article.embedding;
    });

    renderRecommendations(diverseRecommendations);
    await renderEvaluation();

    if (ranked.length === 0) {
      const message = document.createElement("p");
      message.className = "empty-recommendations";
      message.textContent =
        "Feeds loaded, but no articles matched your current interests.";

      list.append(message);
    }

  } catch (error) {
    console.error("Recommendation loading failed:", error);

    list.textContent =
      "Unable to load recommendations. Please try again later.";
  }
}

loadRecommendations();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.interestProfile) {
    loadRecommendations();
  }
});
