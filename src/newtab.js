const SETTINGS_KEY = "settings";
const EVENTS_KEY = "readingEvents";
const FEEDBACK_KEY = "articleFeedback";

const toggle = document.getElementById("tracking-toggle");
const statusText = document.getElementById("tracking-status");
const activityList = document.getElementById("activity-list");
const clearButton = document.getElementById("clear-button");

async function loadDashboard() {
  const data = await chrome.storage.local.get([SETTINGS_KEY, EVENTS_KEY, "interestProfile"]);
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
    desc.textContent = "Enable tracking, visit a few pages, and your local activity will appear here.";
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
    meta.textContent = `${event.dwellSeconds ?? 0}s reading · ${event.maxScrollPercent ?? 0}% scroll`;

    card.append(title, domain, meta);
    activityList.append(card);
  }
}

toggle.addEventListener("change", async () => {
  const settings = { trackingEnabled: toggle.checked };
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  updateStatus(toggle.checked);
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

  const maxScore = Math.max(...profile.map(item => item.score), 0);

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
    renderInterestProfile(changes.interestProfile.newValue || []);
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


// Store article relevance judgments locally.
async function saveArticleFeedback(url, relevant) {
  const data = await chrome.storage.local.get(FEEDBACK_KEY);
  const feedback = data[FEEDBACK_KEY] || {};

  feedback[url] = {
    relevant,
    ratedAt: Date.now()
  };

  await chrome.storage.local.set({ [FEEDBACK_KEY]: feedback });
}

// Calculate metrics using articles with explicit relevance feedback.
async function renderEvaluation(recommendations) {
  const panel = document.getElementById("evaluation-metrics");
  const data = await chrome.storage.local.get(FEEDBACK_KEY);
  const feedback = data[FEEDBACK_KEY] || {};

  // Only use relevance judgments for articles in the current candidate set.
  const judgedArticles = recommendations.filter(
    article => feedback[article.url] !== undefined
  );

  const relevantUrls = judgedArticles
    .filter(article => feedback[article.url].relevant === true)
    .map(article => article.url);

  // Evaluate only the top five recommendations.
  const topFive = recommendations.slice(0, 5);

  const judgedTop = topFive.filter(
    article => feedback[article.url] !== undefined
  );

  const relevantTopCount = judgedTop.filter(
    article => feedback[article.url].relevant === true
  ).length;

  const precision = judgedTop.length
    ? calculatePrecisionAtK(
        judgedTop,
        relevantUrls,
        judgedTop.length
      )
    : null;

  const recall = relevantUrls.length
    ? calculateRecallAtK(recommendations, relevantUrls, 5)
    : null;

  panel.replaceChildren();

  const summary = document.createElement("p");
  summary.textContent =
    `Rated articles: ${judgedArticles.length} · ` +
    `Relevant: ${relevantUrls.length} · ` +
    `Top-5 judgments: ${judgedTop.length}/5`;

  const metrics = document.createElement("p");
  metrics.textContent =
    `Judged precision: ${precision === null ? "N/A" : precision} · ` +
    `Judged recall@5: ${recall === null ? "N/A" : recall}`;

  const note = document.createElement("p");
  note.textContent =
    "Metrics use explicit feedback only. Unrated articles are excluded.";

  panel.append(summary, metrics, note);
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
    relevantButton.textContent = "Relevant";
    relevantButton.type = "button";

    const notRelevantButton = document.createElement("button");
    notRelevantButton.textContent = "Not relevant";
    notRelevantButton.type = "button";

    relevantButton.addEventListener("click", async () => {
      await saveArticleFeedback(article.url, true);
      relevantButton.textContent = "Marked relevant ✓";
      notRelevantButton.textContent = "Not relevant";
      await renderEvaluation(window.currentRecommendations || []);
    });

    notRelevantButton.addEventListener("click", async () => {
      await saveArticleFeedback(article.url, false);
      notRelevantButton.textContent = "Marked not relevant ✓";
      relevantButton.textContent = "Relevant";
      await renderEvaluation(window.currentRecommendations || []);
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
      renderRecommendations([]);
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

    const ranked = rankArticles(result.articles, profile);

    window.currentRecommendations = ranked;
    renderRecommendations(ranked);
    await renderEvaluation(ranked);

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
