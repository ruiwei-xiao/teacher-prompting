import assert from "node:assert/strict";
import { findFillIn, listFillIns } from "./fill-ins";

assert.deepEqual(findFillIn("for [course code and name]."), { start: 4, end: 26 });
assert.equal(findFillIn("use \\[ x^2 \\] for math"), null);
assert.equal(findFillIn("see [docs](https://x.y)"), null);
assert.equal(findFillIn("an empty [ ] pair"), null);
assert.deepEqual(listFillIns("A [one] and [two] but \\[ no \\]"), ["[one]", "[two]"]);
console.log("fill-ins selftest ok");
