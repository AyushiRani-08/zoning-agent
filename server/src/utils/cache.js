class TtlCache {
  constructor({ maxEntries = 200, ttlMs = 5 * 60 * 1000 } = {}) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this.store = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses += 1;
      return null;
    }
    // Refresh insertion order for LRU eviction
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key, value) {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  stats() {
    return { size: this.store.size, hits: this.hits, misses: this.misses };
  }

  clear() {
    this.store.clear();
  }
}

const studyCache = new TtlCache({ maxEntries: 300, ttlMs: 5 * 60 * 1000 });

module.exports = { TtlCache, studyCache };
