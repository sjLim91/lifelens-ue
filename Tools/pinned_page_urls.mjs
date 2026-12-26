// Compare the browser's final document and module with the pinned response keys.
// Cache-busting queries and fragments do not change the archived file.
export function matchesPinnedPage(base, entryPath, documentHref, moduleHref) {
  const expected = new URL(base);
  function matches(href, path) {
    if (typeof href !== 'string' || !URL.canParse(href)) return false;
    const actual = new URL(href);
    return actual.protocol === expected.protocol && actual.origin === expected.origin
      && !actual.username && !actual.password && actual.pathname === path;
  }
  return matches(documentHref, expected.pathname) && matches(moduleHref, entryPath);
}
