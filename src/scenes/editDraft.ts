export function editDraft(
  value: string,
  from: number,
  to: number,
  key: string,
  limit: number,
): { value: string; caret: number } | null {
  let left = value.slice(0, from);
  const right = value.slice(to);
  // DOM selection offsets count UTF-16 units and can split a surrogate pair.
  const unpaired = /[\ud800-\udfff]/u;
  if (unpaired.test(left) || unpaired.test(right) || unpaired.test(key))
    return null;

  if (key !== "Backspace") left += key;
  else if (from === to) left = left.replace(/.$/su, "");

  if (left.length + right.length > limit) return null;
  return { value: left + right, caret: left.length };
}
