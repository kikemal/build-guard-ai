export interface CursorPageParams {
  cursor?: string | undefined;
  limit?: number | undefined;
}

export interface CursorPageResult<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * Normalizes cursor pagination inputs.
 * @param params - Raw cursor/limit query values
 * @returns Sanitized limit (1–100) and optional cursor
 */
export function normalizeCursorParams(params: CursorPageParams): {
  cursor: string | undefined;
  limit: number;
} {
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
  return {
    cursor: params.cursor,
    limit,
  };
}

/**
 * Builds a cursor page from a take+1 query result.
 * @param rows - Rows fetched with take = limit + 1
 * @param limit - Page size
 * @param getCursor - Extracts cursor id from the last included item
 * @returns Items and nextCursor
 */
export function toCursorPage<T>(
  rows: T[],
  limit: number,
  getCursor: (item: T) => string
): CursorPageResult<T> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last !== undefined ? getCursor(last) : null,
  };
}
