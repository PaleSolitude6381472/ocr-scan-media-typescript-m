import assert from "node:assert/strict";
import { chooseSearchableText } from "./receipt_sender.ts";

assert.equal(chooseSearchableText({ result: { text: "  Order 1042 total $48.90  " } }), "Order 1042 total $48.90");
assert.equal(chooseSearchableText({ status: "queued" }), "");
console.log("receipt decision test passed");
