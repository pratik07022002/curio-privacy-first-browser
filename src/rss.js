// RSS parsing, content cleanup and local caching.

const RSS_CACHE_KEY = "rssArticleCache";
const RSS_CACHE_DURATION = 30 * 60 * 1000;

// Convert RSS HTML fragments into readable plain text.
function cleanHtml(value) {
  const template = document.createElement("template");
  template.innerHTML = value || "";

  template.content.querySelectorAll(
    "script, style, img, iframe, svg, noscript"
  ).forEach(element => element.remove());

  return (template.content.textContent || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1500);
}

// Parse RSS 2.0 XML into a consistent article format.
function parseRss(xmlText, sourceName = "RSS Feed") {
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, "application/xml");

  if (xml.querySelector("parsererror")) {
    throw new Error("Invalid RSS XML received.");
  }

  const items = Array.from(xml.querySelectorAll("channel > item"));

  return items.map(item => {
    const title = cleanHtml(
      item.querySelector("title")?.textContent || ""
    );

    const description = cleanHtml(
      item.querySelector("description")?.textContent || ""
    );

    const url = item.querySelector("link")?.textContent?.trim() || "";
    const publishedAt =
      item.querySelector("pubDate")?.textContent?.trim() || "";

    return {
      title,
      description,
      url,
      publishedAt,
      source: sourceName
    };
  }).filter(article => {
    try {
      const parsedUrl = new URL(article.url);
      return article.title &&
        ["http:", "https:"].includes(parsedUrl.protocol);
    } catch {
      return false;
    }
  });
}

// Fetch articles from configured RSS sources.
async function fetchRssFeeds(feeds) {
  const results = await Promise.allSettled(
    feeds.map(async feed => {
      const response = await fetch(feed.url, {
        headers: { Accept: "application/rss+xml, application/xml, text/xml" }
      });

      if (!response.ok) {
        throw new Error(`${feed.name}: HTTP ${response.status}`);
      }

      return parseRss(await response.text(), feed.name);
    })
  );

  const articles = [];
  const failedFeeds = [];

  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      articles.push(...result.value);
    } else {
      failedFeeds.push({
        name: feeds[index].name,
        error: result.reason?.message || "Unknown error"
      });
    }
  });

  const uniqueArticles = Array.from(
    new Map(articles.map(article => [article.url, article])).values()
  );

  return {
    articles: uniqueArticles,
    failedFeeds
  };
}

// Return cached articles while the cache is fresh.
async function getCachedRssArticles() {
  const result = await chrome.storage.local.get(RSS_CACHE_KEY);
  const cache = result[RSS_CACHE_KEY];

  if (!cache || !Array.isArray(cache.articles)) {
    return null;
  }

  const age = Date.now() - cache.savedAt;

  if (age > RSS_CACHE_DURATION) {
    return null;
  }

  return cache.articles;
}

// Fetch fresh articles, falling back to the previous cache if necessary.
async function getRssArticles(feeds) {
  const cachedArticles = await getCachedRssArticles();

  if (cachedArticles) {
    return {
      articles: cachedArticles,
      failedFeeds: [],
      fromCache: true
    };
  }

  const result = await fetchRssFeeds(feeds);

  if (result.articles.length > 0) {
    await chrome.storage.local.set({
      [RSS_CACHE_KEY]: {
        articles: result.articles,
        savedAt: Date.now()
      }
    });

    return { ...result, fromCache: false };
  }

  const previous = await chrome.storage.local.get(RSS_CACHE_KEY);
  const oldArticles = previous[RSS_CACHE_KEY]?.articles || [];

  return {
    articles: oldArticles,
    failedFeeds: result.failedFeeds,
    fromCache: oldArticles.length > 0
  };
}
