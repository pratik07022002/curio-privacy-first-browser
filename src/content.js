(() => {
  let startedAt = null;
  let maxScrollPercent = 0;
  let sent = false;
  let trackingEnabled = false;

  chrome.storage.local.get("settings", result => {
    trackingEnabled = Boolean(result.settings?.trackingEnabled);

    if (trackingEnabled) {
      startSession();
    }
  });

  function startSession() {
    startedAt = Date.now();
    maxScrollPercent = 0;
    sent = false;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.settings) return;

    const enabled = Boolean(
      changes.settings.newValue?.trackingEnabled
    );

    if (enabled && !trackingEnabled) {
      trackingEnabled = true;
      startSession();
    } else if (!enabled) {
      trackingEnabled = false;
      startedAt = null;
      sent = true;
    }
  });

  function updateScrollDepth() {
    if (!trackingEnabled) return;

    const doc = document.documentElement;
    const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);

    const percent = Math.min(
      100,
      Math.round((window.scrollY / scrollable) * 100)
    );

    maxScrollPercent = Math.max(maxScrollPercent, percent);
  }

  function sendActivity() {
    if (!trackingEnabled || sent || startedAt === null) return;

    sent = true;
    updateScrollDepth();

    // Extract page content only after confirming tracking is enabled.
    const contentRoot =
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.querySelector('[role="main"]') ||
      document.body;

    const contentClone = contentRoot.cloneNode(true);

    contentClone.querySelectorAll(
      'nav, footer, aside, form, button, script, style, noscript, ' +
      '[role="navigation"], [role="complementary"], [aria-hidden="true"]'
    ).forEach(element => element.remove());

    const pageText = (contentClone.innerText || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 12000);

    const dwellSeconds = Math.max(
      0,
      Math.round((Date.now() - startedAt) / 1000)
    );

    chrome.runtime.sendMessage({
      type: "READING_ACTIVITY",
      payload: {
        title: document.title.slice(0, 200),
        url: location.href,
        domain: location.hostname,
        dwellSeconds,
        maxScrollPercent,
        text: pageText
      }
    }).catch(() => {});
  }

  window.addEventListener("scroll", updateScrollDepth, {
    passive: true
  });

  window.addEventListener("pagehide", sendActivity, {
    once: true
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      sendActivity();
    }
  }, { once: true });
})();
