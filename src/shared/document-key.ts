/** A checkout qualifies the content read while all copies still share a discussion. */
export const documentReference = (key: string) => {
  if (key.startsWith('doc:')) return { home: key }
  const copy = /^doc-copy:([^/]+)\/(.+)$/.exec(key)
  if (copy) return { home: 'doc:' + copy[2], checkout: copy[1] }
}
