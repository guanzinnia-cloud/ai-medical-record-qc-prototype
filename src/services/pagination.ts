export function pageWindow(page: number, pageCount: number, max = 5) {
  const safeCount = Math.max(1, pageCount)
  const safePage = Math.min(Math.max(1, page), safeCount)
  const start = Math.min(safePage, Math.max(1, safeCount - max + 1))
  const end = Math.min(safeCount, start + max - 1)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}
