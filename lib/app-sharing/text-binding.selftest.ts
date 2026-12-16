import assert from "node:assert/strict";
import { diffToSplice, transformIndex } from "./text-binding";

function apply(text: string, s: ReturnType<typeof diffToSplice>) {
  if (!s) return text;
  return (
    text.slice(0, s.index) + s.insert + text.slice(s.index + s.deleteCount)
  );
}

const cases: Array<[string, string]> = [
  ["", "hello"],
  ["hello", ""],
  ["hello world", "hello brave world"],
  ["aaaa", "aaa"],
  ["abc", "xbc"],
  ["Role: tutor\n", "Role: kind tutor\nGoal: x"],
];
for (const [a, b] of cases) {
  assert.equal(apply(a, diffToSplice(a, b)), b, `${a} -> ${b}`);
}
assert.equal(diffToSplice("same", "same"), null);

// Insert before caret moves it; insert after does not.
assert.equal(transformIndex([{ retain: 2 }, { insert: "XY" }], 5), 7);
assert.equal(transformIndex([{ retain: 6 }, { insert: "XY" }], 5), 5);
// Delete before caret pulls it back; delete spanning the caret clamps to start.
assert.equal(transformIndex([{ retain: 1 }, { delete: 2 }], 5), 3);
assert.equal(transformIndex([{ retain: 3 }, { delete: 5 }], 5), 3);
assert.equal(transformIndex([{ retain: 6 }, { delete: 2 }], 5), 5);
// Insert at the very start.
assert.equal(transformIndex([{ insert: "abc" }], 0), 3);

console.log("text-binding selftest ok");
