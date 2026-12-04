const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const context = vm.createContext({});

vm.runInContext(
  fs.readFileSync("src/evaluation.js", "utf8") +
  `
  this.calculatePrecisionAtK = calculatePrecisionAtK;
  this.calculateRecallAtK = calculateRecallAtK;
  `,
  context
);

const recommendations = [
  { url: "a" },
  { url: "b" },
  { url: "c" },
  { url: "d" },
  { url: "e" }
];

// Test 1: Precision@5
assert.strictEqual(
  context.calculatePrecisionAtK(recommendations, ["a", "c", "x"], 5),
  0.4
);

// Test 2: Recall@5
assert.strictEqual(
  context.calculateRecallAtK(recommendations, ["a", "c", "x"], 5),
  0.6667
);

// Test 3: Fewer than five recommendations
assert.strictEqual(
  context.calculatePrecisionAtK(
    recommendations.slice(0, 3),
    ["a", "b"],
    5
  ),
  0.4
);

// Test 4: Empty relevance judgments
assert.strictEqual(
  context.calculateRecallAtK(recommendations, [], 5),
  0
);

// Test 5: Invalid K must throw an error
assert.throws(
  () => context.calculatePrecisionAtK(recommendations, ["a"], 0)
);

console.log("All 5 evaluation test cases passed.");
