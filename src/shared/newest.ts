/**
 * Sets `key` in `map` as its newest entry and forgets the oldest past `max`: a `Map` iterates in the order its keys
 * were set, so the first is the one set longest ago. Answers `value`.
 */
export const keepNewest = <K, V>(map: Map<K, V>, key: K, value: V, max: number): V => {
  map.delete(key)
  map.set(key, value)
  if (map.size > max) map.delete(map.keys().next().value!)
  return value
}
