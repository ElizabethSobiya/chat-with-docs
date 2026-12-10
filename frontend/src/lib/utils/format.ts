export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const mb = bytes / 1024 / 1024;
  if (mb < 1) return `${Math.round(bytes / 1024)} KB`;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

export function formatPageCount(pageCount: number | null): string | null {
  if (pageCount === null) return null;
  return `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`;
}

/** "2 pages are images" — the wording of the inline indexing caveat. */
export function formatImageOnlyPages(count: number): string {
  return count === 1
    ? '1 page is an image, so its text is not searchable'
    : `${count} pages are images, so their text is not searchable`;
}
