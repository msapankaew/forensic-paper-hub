export const MISSING_ABSTRACT_NOTE =
  'วารสารต้นทางไม่ได้เปิดเผยบทคัดย่อในฐานข้อมูลเปิด กรุณากดดูที่หน้าบทความต้นทาง'

/**
 * Reconstructs plain text abstract from OpenAlex's abstract_inverted_index object.
 * Returns null if the index is missing or produces empty text.
 */
export function reconstructAbstract(
  invertedIndex: Record<string, number[]> | null | undefined,
): string | null {
  if (!invertedIndex || typeof invertedIndex !== 'object') {
    return null
  }

  const entries = Object.entries(invertedIndex)
  if (entries.length === 0) {
    return null
  }

  const positionedWords: Array<[number, string]> = []
  for (const [word, positions] of entries) {
    if (!Array.isArray(positions)) {
      continue
    }
    for (const pos of positions) {
      if (typeof pos === 'number' && Number.isFinite(pos) && pos >= 0) {
        positionedWords.push([pos, word])
      }
    }
  }

  if (positionedWords.length === 0) {
    return null
  }

  positionedWords.sort((a, b) => a[0] - b[0])
  const reconstructed = positionedWords
    .map(([, word]) => word)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()

  return reconstructed.length > 0 ? reconstructed : null
}
