import test from "node:test";
import assert from "node:assert/strict";
import { toastFor } from "../lib/toast.js";

const rec = { name: "Rauno Freiberg", category: "Portfolio", subcategory: "Designer" };

test("toastFor says the page was saved, and under which name and category", () => {
  assert.deepEqual(toastFor("saved", rec), { title: "Saved", detail: "Rauno Freiberg — Portfolio · Designer", name: "Rauno Freiberg", filed: "Portfolio · Designer" });
  assert.deepEqual(toastFor("exists", rec), { title: "Already saved", detail: "Rauno Freiberg — Portfolio · Designer", name: "Rauno Freiberg", filed: "Portfolio · Designer" });
  assert.equal(toastFor("saved", { name: "X", category: "Other" }).detail, "X — Other");
});

test("toastFor says nothing about the tab: saving leaves it as it is", () => {
  for (const status of ["saved", "exists"]) assert.doesNotMatch(JSON.stringify(toastFor(status, rec)), /tab|clos|pinned/i);
});

test("toastFor stays quiet when nothing was saved", () => {
  assert.equal(toastFor("unsaveable", rec), null);
  assert.equal(toastFor("error", rec), null);
});
