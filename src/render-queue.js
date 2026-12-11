// Run layout in a new browser task, not in the expansion click's microtask
// chain. Bound the SVG cache so remounting the same fence does not lay it out
// again. A failed or cancelled task never prevents subsequent diagrams.
export function createRenderQueue({ yieldTask = () => new Promise(resolve => setTimeout(resolve, 0)), maxEntries = 8, maxCharacters = 2_000_000 } = {}) {
  let tail = Promise.resolve();
  const cache = new Map();
  let characters = 0;
  return function enqueue(key, operation, isCurrent = () => true) {
    const result = tail.then(async () => {
      await yieldTask();
      if (!isCurrent()) throw new DOMException('Render cancelled', 'AbortError');
      if (cache.has(key)) {
        const value = cache.get(key);
        cache.delete(key);
        cache.set(key, value);
        return value;
      }
      const value = await operation();
      if (isCurrent() && key.length + value.length <= maxCharacters) {
        cache.set(key, value);
        characters += key.length + value.length;
        while (cache.size > maxEntries || characters > maxCharacters) {
          const oldest = cache.keys().next().value;
          characters -= oldest.length + cache.get(oldest).length;
          cache.delete(oldest);
        }
      }
      return value;
    });
    tail = result.catch(() => {});
    return result;
  };
}
