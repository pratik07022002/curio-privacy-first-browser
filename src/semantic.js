import { pipeline, env } from "@huggingface/transformers";

const MODEL_ID = "onnx-community/all-MiniLM-L6-v2-ONNX";

let extractor = null;
let loadingPromise = null;

// Configure Transformers.js for packaged, local-only model files.
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = chrome.runtime.getURL("models/");
env.useBrowserCache = true;

// Configure ONNX Runtime to use the packaged WASM runtime.
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

env.backends.onnx.wasm.wasmPaths = {
  wasm: chrome.runtime.getURL(
    "vendor/onnxruntime/ort-wasm-simd-threaded.wasm"
  ),
  mjs: chrome.runtime.getURL(
    "vendor/onnxruntime/ort-wasm-simd-threaded.mjs"
  )
};

async function loadModel() {
  if (extractor) return extractor;
  if (loadingPromise) return loadingPromise;

  loadingPromise = pipeline(
    "feature-extraction",
    MODEL_ID,
    {
      device: "wasm",
      dtype: "q4",
      local_files_only: true,
      subfolder: "onnx",
      use_external_data_format: {
        "model_q4.onnx": 1
      }
    }
  );

  try {
    extractor = await loadingPromise;
    return extractor;
  } catch (error) {
    loadingPromise = null;
    throw error;
  }
}

async function embed(text) {
  if (!text || !String(text).trim()) {
    throw new Error("Cannot generate an embedding from empty text.");
  }

  const model = await loadModel();

  const output = await model(String(text), {
    pooling: "mean",
    normalize: true
  });

  const vector = output.tolist()[0];

  if (vector.length !== 384) {
    throw new Error(
      `Unexpected embedding size: ${vector.length}`
    );
  }

  return vector;
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    throw new Error("Embedding dimensions do not match.");
  }

  let dot = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }

  return dot;
}

window.CurioAI = {
  loadModel,
  embed,
  cosineSimilarity
};
