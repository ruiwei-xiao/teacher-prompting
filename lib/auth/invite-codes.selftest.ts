import assert from "node:assert/strict";
import { isValidInviteCode, signUpOpen } from "./invite-codes";

assert.equal(signUpOpen(""), false);
assert.equal(signUpOpen(undefined), false);
assert.equal(isValidInviteCode("ANY", ""), false, "closed when no codes");
assert.equal(signUpOpen("PAICRAFT27, csc111"), true);
assert.equal(isValidInviteCode("paicraft27", "PAICRAFT27, csc111"), true, "case-insensitive");
assert.equal(isValidInviteCode("  CSC111 ", "PAICRAFT27, csc111"), true, "trimmed");
assert.equal(isValidInviteCode("CSC11", "PAICRAFT27, csc111"), false);
assert.equal(isValidInviteCode(42, "PAICRAFT27"), false);
assert.equal(isValidInviteCode("abc", "abc"), false, "codes under 4 chars are ignored");
console.log("invite-codes selftest ok");
