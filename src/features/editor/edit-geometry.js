/** Inclusive, row-major traversal shared by editor tools; callback results never stop a selection. */
export function visitEditorRectangle(left, top, right, bottom, visit) {
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) Reflect.apply(visit, undefined, [x, y]);
  }
}
