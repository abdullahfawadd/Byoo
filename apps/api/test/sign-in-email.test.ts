import assert from "node:assert/strict";
import test from "node:test";
import { otpLifetimeSeconds, signInEmail } from "../src/sign-in-email.js";

test("email keeps a leading-zero code intact, out of the subject, with the server's lifetime", () => {
  const { subject, text, html } = signInEmail("012348");
  assert.ok(!subject.includes("012348"));
  assert.equal(html.match(/012348/g)?.length, 1);
  for (const body of [text, html]) {
    assert.ok(body.includes("012348"));
    assert.ok(body.includes(otpLifetimeSeconds / 60 + " minutes"));
  }
  assert.doesNotMatch(html, /<script\b|<img\b|https?:\/\//i);
  assert.throws(() => signInEmail("<99999"));
});
