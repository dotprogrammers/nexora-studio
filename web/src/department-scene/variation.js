// A stable number for a name. The same person, tree or plank looks the same on every visit.
export function variation(id) {
  let hash = 2166136261;
  for (const letter of id) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
  return hash >>> 0;
}
