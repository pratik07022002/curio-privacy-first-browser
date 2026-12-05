const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const { performance } = require("perf_hooks");

const context = vm.createContext({
  window: {},
  performance
});

vm.runInContext(
  fs.readFileSync("src/evaluation.js", "utf8"),
  context
);

const evaluation = context.window.CurioEvaluation;

// Test 1: judged precision, recall, and coverage.
const recommendations = [
  { url: "a" },
  { url: "b" },
  { url: "c" },
  { url: "d" },
  { url: "e" }
];

const feedback = {
  a: { relevant: true },
  b: { relevant: false },
  x: { relevant: true }
};

const metrics = evaluation.calculateJudgedMetrics(
  recommendations,
  feedback,
  [...recommendations, { url: "x" }],
  5
);

assert.strictEqual(metrics.precision, 0.5);
assert.strictEqual(metrics.recall, 0.5);
assert.strictEqual(metrics.ratedInTopK, 2);
assert.strictEqual(metrics.relevantInTopK, 1);
assert.strictEqual(metrics.totalRelevant, 2);
assert.strictEqual(metrics.coverage, 0.4);

// Test 2: unrated recommendations do not count as judged.
const noJudgments = evaluation.calculateJudgedMetrics(
  [{ url: "unknown" }],
  {},
  [{ url: "unknown" }],
  5
);

assert.strictEqual(noJudgments.precision, null);
assert.strictEqual(noJudgments.recall, null);
assert.strictEqual(noJudgments.ratedInTopK, 0);

// Test 3: deterministic stratified feedback split.
const split = evaluation.splitFeedback({
  a: { relevant: true },
  b: { relevant: true },
  c: { relevant: false },
  d: { relevant: false }
}, 0.5);

assert.strictEqual(Object.keys(split.training).length, 2);
assert.strictEqual(Object.keys(split.test).length, 2);

// Test 4: invalid training ratio is rejected.
assert.throws(
  () => evaluation.splitFeedback(feedback, 1),
  /Training ratio/
);

// Test 5: stratified folds preserve all judgments.
const foldFeedback = {};

for (let i = 0; i < 5; i++) {
  foldFeedback[`positive-${i}`] = { relevant: true };
  foldFeedback[`negative-${i}`] = { relevant: false };
}

const folds = evaluation.createStratifiedFolds(
  foldFeedback,
  5,
  42
);

assert.strictEqual(folds.length, 5);

for (const fold of folds) {
  assert.strictEqual(Object.keys(fold.test).length, 2);
  assert.strictEqual(Object.keys(fold.training).length, 8);
}

// Test 6: benchmark returns timing and ranking results.
(async () => {
  const benchmark = await evaluation.benchmarkRanking(
    async () => [{ url: "result" }],
    1,
    3
  );

  assert.strictEqual(benchmark.ranked[0].url, "result");
  assert.strictEqual(benchmark.runs, 3);
  assert.strictEqual(benchmark.warmups, 1);
  assert.ok(benchmark.averageMs >= 0);
  assert.ok(benchmark.medianMs >= 0);

  console.log("All 6 evaluation test cases passed.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
