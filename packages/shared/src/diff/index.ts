export type LineDiffRowKind = "context" | "added" | "removed"
export interface LineDiffRow {
  readonly kind: LineDiffRowKind
  readonly beforeNumber: number | null
  readonly afterNumber: number | null
  readonly text: string
}

interface CollapsedDiffGap {
  readonly kind: "gap"
  readonly hiddenCount: number
}

export type CollapsedDiffRow = LineDiffRow | CollapsedDiffGap
export interface SideBySideDiffRow {
  readonly kind: "context" | "change" | "gap"
  readonly before: LineDiffRow | null
  readonly after: LineDiffRow | null
  readonly hiddenCount?: number
}

export interface LineDiffOptions {
  readonly maxLines?: number
}

export interface CollapseOptions {
  readonly context?: number
}

const DEFAULT_MAX_DIFF_LINES = 5000
const DEFAULT_COLLAPSE_CONTEXT = 3
const splitLines = (content: string) =>
  content === "" ? [] : content.replace(/\r?\n$/, "").split(content.includes("\r") ? /\r?\n/ : "\n")
export const diffLines = (before: string, after: string, options: LineDiffOptions = {}): ReadonlyArray<LineDiffRow> => {
  const left = splitLines(before)
  const right = before === after ? left : splitLines(after)
  const rows = new Array<LineDiffRow>(left.length + right.length)
  let countRows = 0
  let x = 0
  let y = 0
  const emit = (kind: LineDiffRowKind) => {
    const text = kind === "added" ? right[y] : left[x]
    if (kind !== "added") {
      x++
    }
    if (kind !== "removed") {
      y++
    }
    rows[countRows++] = {
      kind,
      text,
      beforeNumber: kind === "added" ? null : x,
      afterNumber: kind === "removed" ? null : y,
    }
  }
  const replace = (endX: number, endY: number) => {
    while (x < endX) {
      emit("removed")
    }
    while (y < endY) {
      emit("added")
    }
  }
  const limit = options.maxLines ?? DEFAULT_MAX_DIFF_LINES
  if (Math.max(left.length, right.length) > limit) {
    replace(left.length, right.length)
    return rows
  }
  const origin = Math.ceil((left.length + right.length) / 2) + 1
  const Vector = 2 * origin + 1 <= 32_767 ? Int16Array : Int32Array
  const forward = new Vector(2 * origin + 1)
  const reverse = new Vector(2 * origin + 1)
  const bucket = (line: string) => {
    let hash = line.length
    for (let i = 0; i < line.length; i++) hash = Math.imul(hash, 31) + line.charCodeAt(i)
    return (hash >>> 0) % forward.length
  }
  const sparseDiff = (endX: number, endY: number) => {
    if (Math.max(endX, endY) > DEFAULT_MAX_DIFF_LINES) return false
    for (let i = x; i < endX; i++) {
      const key = bucket(left[i])
      reverse[i] = forward[key]
      forward[key] = i + 1
    }
    // Descending matches prevent a right-hand line from extending its own subsequence.
    const capacity = DEFAULT_MAX_DIFF_LINES
    const tails = new Uint16Array(Math.min(endX - x, endY - y) + 1)
    const matches = new Uint16Array((capacity + 1) * 3)
    let count = 0
    let length = 0
    for (let j = y; j < endY; j++) {
      for (let link = forward[bucket(right[j])]; link; link = reverse[link - 1]) {
        if (left[link - 1] !== right[j]) continue
        if (++count > capacity) return false
        let lo = 1
        let hi = length + 1
        while (lo < hi) {
          const mid = (lo + hi) >>> 1
          if (matches[3 * tails[mid]] < link) lo = mid + 1
          else hi = mid
        }
        matches[3 * count] = link
        matches[3 * count + 1] = j
        matches[3 * count + 2] = tails[lo - 1]
        tails[lo] = count
        if (lo > length) length = lo
      }
    }
    for (let index = length; index > 1; index--) tails[index - 1] = matches[3 * tails[index] + 2]
    for (let index = 1; index <= length; index++) {
      const offset = 3 * tails[index]
      replace(matches[offset] - 1, matches[offset + 1])
      emit("context")
    }
    return true
  }
  const bisect = (endX: number, endY: number) => {
    const width = endX - x
    const height = endY - y
    const delta = width - height
    const depth = Math.ceil((width + height) / 2)
    for (const vector of [forward, reverse]) {
      vector.fill(-1, origin - depth - 1, origin + depth + 2)
      vector[origin + 1] = 0
    }
    for (let distance = 0; distance <= depth; distance++) {
      for (const backwards of [false, true]) {
        const current = backwards ? reverse : forward
        const opposite = backwards ? forward : reverse
        for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
          const index = origin + diagonal
          let i =
            diagonal === -distance || (diagonal !== distance && current[index - 1] < current[index + 1])
              ? current[index + 1]
              : current[index - 1] + 1
          let j = i - diagonal
          while (
            i < width &&
            j < height &&
            left[backwards ? endX - i - 1 : x + i] === right[backwards ? endY - j - 1 : y + j]
          ) {
            i++
            j++
          }
          current[index] = i
          const other = delta - diagonal
          const otherDepth = backwards ? distance : distance - 1
          if (
            Math.abs(other) <= otherDepth &&
            (otherDepth - other) % 2 === 0 &&
            i + opposite[origin + other] >= width
          ) {
            return backwards ? [endX - i, endY - j] : [x + i, y + j]
          }
        }
      }
    }
    return [x, y]
  }
  const visit = (endX: number, endY: number, first = false) => {
    while (x < endX && y < endY && left[x] === right[y]) {
      emit("context")
    }
    let suffix = 0
    while (x < endX - suffix && y < endY - suffix && left[endX - suffix - 1] === right[endY - suffix - 1]) {
      suffix++
    }
    const a = endX - suffix
    const b = endY - suffix
    if (x < a && y < b && !(first && a - x + b - y > 256 && sparseDiff(a, b))) {
      const [midX, midY] = bisect(a, b)
      if ((midX > x || midY > y) && (midX < a || midY < b)) {
        visit(midX, midY)
        visit(a, b)
      }
    }
    replace(a, b)
    while (x < endX) {
      emit("context")
    }
  }
  visit(left.length, right.length, true)
  rows.length = countRows
  return rows
}

export const collapseDiffLines = (
  rows: ReadonlyArray<LineDiffRow>,
  options: CollapseOptions = {}
): ReadonlyArray<CollapsedDiffRow> => {
  const context = options.context ?? DEFAULT_COLLAPSE_CONTEXT
  const hasChanges = rows.some((row) => row.kind !== "context")
  if (!hasChanges) return rows
  const keep = Array.from({ length: rows.length }, () => false)
  rows.forEach((row, index) => {
    if (row.kind === "context") return
    for (
      let neighbor = Math.max(0, index - context);
      neighbor <= Math.min(rows.length - 1, index + context);
      neighbor += 1
    ) {
      keep[neighbor] = true
    }
  })
  const collapsed: Array<CollapsedDiffRow> = []
  let hiddenRun = 0
  const flushHiddenRun = () => {
    if (hiddenRun > 0) {
      collapsed.push({ kind: "gap", hiddenCount: hiddenRun })
      hiddenRun = 0
    }
  }
  rows.forEach((row, index) => {
    if (keep[index]) {
      flushHiddenRun()
      collapsed.push(row)
    } else {
      hiddenRun += 1
    }
  })
  flushHiddenRun()
  return collapsed
}

interface SideBySideChangeGroup {
  readonly beforeRows: ReadonlyArray<LineDiffRow>
  readonly afterRows: ReadonlyArray<LineDiffRow>
  readonly nextIndex: number
}

const collectSideBySideChangeGroup = (
  rows: ReadonlyArray<CollapsedDiffRow>,
  startIndex: number
): SideBySideChangeGroup => {
  const beforeRows: Array<LineDiffRow> = []
  const afterRows: Array<LineDiffRow> = []
  let nextIndex = startIndex
  while (nextIndex < rows.length && rows[nextIndex].kind !== "context" && rows[nextIndex].kind !== "gap") {
    const row = rows[nextIndex]
    if (row.kind === "removed") {
      beforeRows.push(row)
    } else if (row.kind === "added") {
      afterRows.push(row)
    }
    nextIndex += 1
  }
  return { beforeRows, afterRows, nextIndex }
}

const pairSideBySideChangeGroup = (group: SideBySideChangeGroup): ReadonlyArray<SideBySideDiffRow> =>
  Array.from({ length: Math.max(group.beforeRows.length, group.afterRows.length) }, (_, index) => ({
    kind: "change",
    before: group.beforeRows[index] ?? null,
    after: group.afterRows[index] ?? null,
  }))
export const toSideBySideDiffRows = (rows: ReadonlyArray<CollapsedDiffRow>): ReadonlyArray<SideBySideDiffRow> => {
  const sideBySideRows: Array<SideBySideDiffRow> = []
  let index = 0
  while (index < rows.length) {
    const row = rows[index]
    if (row.kind === "gap") {
      sideBySideRows.push({ kind: "gap", before: null, after: null, hiddenCount: row.hiddenCount })
      index += 1
    } else if (row.kind === "context") {
      sideBySideRows.push({ kind: "context", before: row, after: row })
      index += 1
    } else {
      const group = collectSideBySideChangeGroup(rows, index)
      sideBySideRows.push(...pairSideBySideChangeGroup(group))
      index = group.nextIndex
    }
  }
  return sideBySideRows
}
