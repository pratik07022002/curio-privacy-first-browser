importScripts("intelligence.js");

const SETTINGS_KEY = "settings";
const EVENTS_KEY = "readingEvents";
const PROFILE_KEY = "interestProfile";

async function getSettings() {
  const result = await chrome.storage.local.get(SETTINGS_KEY);

  return result[SETTINGS_KEY] || {
    trackingEnabled: false
  };
}

chrome.runtime.onMessage.addListener(
  (message, sender, sendResponse) => {
    if (message?.type !== "READING_ACTIVITY") return;

    (async () => {
      const settings = await getSettings();

      if (!settings.trackingEnabled) {
        sendResponse({ ok: false });
        return;
      }

      const result = await chrome.storage.local.get(EVENTS_KEY);
      const events = result[EVENTS_KEY] || [];

      const hostname = (message.payload.domain || "").toLowerCase();

      const excludedTerms = new Set(
        hostname
          .replace(/^www\./, "")
          .split(".")
          .flatMap(part => part.split(/[^a-z0-9]+/))
          .filter(part => part.length > 2)
      );

      const keywords = extractKeywords(
        message.payload.text || "",
        events,
        excludedTerms
      );

      const newEvent = {
        title: message.payload.title,
        url: message.payload.url,
        domain: message.payload.domain,
        dwellSeconds: message.payload.dwellSeconds,
        maxScrollPercent: message.payload.maxScrollPercent,
        keywords,
        recordedAt: Date.now(),
        tabId: sender.tab?.id ?? null
      };

      events.push(newEvent);

      const recentEvents = events.slice(-200);
      const profile = buildInterestProfile(recentEvents);

      await chrome.storage.local.set({
        [EVENTS_KEY]: recentEvents,
        [PROFILE_KEY]: profile
      });

      sendResponse({
        ok: true,
        keywords,
        profile
      });
    })().catch(error => {
      console.error("Activity processing failed:", error);
      sendResponse({ ok: false });
    });

    return true;
  }
);
