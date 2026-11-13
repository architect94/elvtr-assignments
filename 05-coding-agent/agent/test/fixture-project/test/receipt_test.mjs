import { total, format } from "../src/receipt.js";
const fail = (m) => { console.error("FAIL " + m); process.exit(1); };
if (total([{ cents: 150 }, { cents: 275 }]) !== 425) fail("total");
if (typeof format !== "function") fail("format is missing");
if (format(425) !== "$4.25") fail(`format(425) gave ${format(425)}, wanted $4.25`);
if (format(5) !== "$0.05") fail(`format(5) gave ${format(5)}, wanted $0.05`);
console.log("receipt: 4 checks, 0 failures");
