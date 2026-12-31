import assert from "node:assert/strict";
import { chybaPostupu, delkaSuroviny } from "../src/lib/meze";
assert.equal(chybaPostupu("a\n".repeat(200)), null);
assert.ok(chybaPostupu("a\n".repeat(201)));
assert.ok(!delkaSuroviny({ name: "x".repeat(301), amount: "", unit: "" }));
