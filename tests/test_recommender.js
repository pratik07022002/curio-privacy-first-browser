const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const context = vm.createContext({});

vm.runInContext(
  fs.readFileSync("src/recommender.js", "utf8") +
  "\nthis.rankArticles = rankArticles;",
  context
);

const interests = [
  { term: "machine learning", score: 3 },
  { term: "artificial intelligence", score: 2 },
  { term: "python", score: 1 }
];

const articles = [
  {
    title: "Introduction to ML",
    description: "Machine-learning techniques."
  },
  {
    title: "Artificial Intelligence Research",
    description: "Modern AI applications."
  },
  {
    title: "Python Programming",
    description: "Learn Python development."
  },
  {
    title: "Travel and Tourism",
    description: "Explore popular destinations."
  }
];

const ranked = context.rankArticles(articles, interests);

assert.strictEqual(ranked.length, 3);
assert.strictEqual(ranked[0].title, "Introduction to ML");
assert.strictEqual(ranked[1].title, "Artificial Intelligence Research");
assert.strictEqual(ranked[2].title, "Python Programming");

assert.ok(ranked[0].matchedTopics.includes("machine learning"));
assert.ok(ranked[1].matchedTopics.includes("artificial intelligence"));

assert.strictEqual(
  context.rankArticles(articles, []).length,
  0
);

assert.strictEqual(
  context.rankArticles([], interests).length,
  0
);

console.log("All 5 recommender test cases passed.");
