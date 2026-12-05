// Persistent local cache for MiniLM article embeddings.

const EMBEDDING_DB_NAME = "curio-semantic-cache";
const EMBEDDING_STORE = "article-embeddings";
const EMBEDDING_DB_VERSION = 1;

let databasePromise = null;
const memoryEmbeddingCache = new Map();


function openEmbeddingDatabase() {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(
      EMBEDDING_DB_NAME,
      EMBEDDING_DB_VERSION
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(EMBEDDING_STORE)) {
        db.createObjectStore(EMBEDDING_STORE, {
          keyPath: "url"
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      databasePromise = null;
      reject(request.error);
    };
  });

  return databasePromise;
}

async function getCachedEmbedding(url, content) {
  const memoryRecord = memoryEmbeddingCache.get(url);

  if (memoryRecord && memoryRecord.content === content) {
    return memoryRecord.embedding;
  }

  const db = await openEmbeddingDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      EMBEDDING_STORE,
      "readonly"
    );

    const request = transaction
      .objectStore(EMBEDDING_STORE)
      .get(url);

    request.onsuccess = () => {
      const record = request.result;

      if (record && record.content === content) {
        memoryEmbeddingCache.set(url, record);
        resolve(record.embedding);
      } else {
        resolve(null);
      }
    };

    request.onerror = () => reject(request.error);
  });
}

async function saveCachedEmbedding(url, content, embedding) {
  const db = await openEmbeddingDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      EMBEDDING_STORE,
      "readwrite"
    );

    const record = {
      url,
      content,
      embedding,
      updatedAt: Date.now()
    };

    transaction.objectStore(EMBEDDING_STORE).put(record);
    memoryEmbeddingCache.set(url, record);

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function getEmbeddingByUrl(url) {
  const memoryRecord = memoryEmbeddingCache.get(url);

  if (memoryRecord) {
    return memoryRecord.embedding;
  }

  const db = await openEmbeddingDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      EMBEDDING_STORE,
      "readonly"
    );

    const request = transaction
      .objectStore(EMBEDDING_STORE)
      .get(url);

    request.onsuccess = () => {
      const record = request.result;

      if (record) {
        memoryEmbeddingCache.set(url, record);
      }

      resolve(record?.embedding || null);
    };

    request.onerror = () => reject(request.error);
  });
}

async function deleteCachedEmbedding(url) {
  const db = await openEmbeddingDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      EMBEDDING_STORE,
      "readwrite"
    );

    transaction.objectStore(EMBEDDING_STORE).delete(url);
    memoryEmbeddingCache.delete(url);

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function getOrCreateArticleEmbedding(article) {
  const content =
    `${article.title || ""}. ${article.description || ""}`;

  const cached = await getCachedEmbedding(article.url, content);

  if (cached) {
    return { embedding: cached, fromCache: true };
  }

  const embedding = await window.CurioAI.embed(content);

  await saveCachedEmbedding(
    article.url,
    content,
    embedding
  );

  return { embedding, fromCache: false };
}

window.CurioEmbeddingCache = {
  getCachedEmbedding,
  saveCachedEmbedding,
  getOrCreateArticleEmbedding,
  getEmbeddingByUrl,
  deleteCachedEmbedding
};
