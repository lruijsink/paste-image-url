import * as assert from "node:assert/strict";
import { test } from "node:test";
import { rewritePastedText } from "../src/transform";

const image =
  "https://upload.wikimedia.org/wikipedia/commons/6/6a/248_Ashley_Ave_-_2017.jpg";

test("wraps a bare image URL and preserves surrounding text", () => {
  assert.equal(
    rewritePastedText(`My house is ${image} on 5th street`),
    `My house is ![](${image}) on 5th street`,
  );
});

test("leaves non-image URLs unchanged", () => {
  assert.equal(
    rewritePastedText("Read https://example.com/article"),
    "Read https://example.com/article",
  );
});

test("handles multiple URLs and surrounding punctuation", () => {
  assert.equal(
    rewritePastedText(`See (${image}). Then ${image}, thanks.`),
    `See (![](${image})). Then ![](${image}), thanks.`,
  );
});

test("preserves existing Markdown images", () => {
  assert.equal(rewritePastedText(`![house](${image})`), `![house](${image})`);
  assert.equal(
    rewritePastedText(`[![house](${image})](${image})`),
    `[![house](${image})](${image})`,
  );
});

test("converts image hyperlinks to Markdown images with alt text", () => {
  assert.equal(
    rewritePastedText(`[My house](${image})`),
    `![My house](${image})`,
  );
});

test("adds a leading space when an image tag would join a word", () => {
  assert.equal(rewritePastedText(`example${image}`), `example ![](${image})`);
  assert.equal(rewritePastedText(`example_${image}`), `example_ ![](${image})`);
  assert.equal(
    rewritePastedText(`example[house](${image})`),
    `example ![house](${image})`,
  );
  assert.equal(rewritePastedText(`example<${image}>`), `example ![](${image})`);
});

test("does not add a space after a completed image tag", () => {
  assert.equal(
    rewritePastedText(`<${image}>this is valid`),
    `![](${image})this is valid`,
  );
  assert.equal(
    rewritePastedText(`[house](${image})this is valid`),
    `![house](${image})this is valid`,
  );
});

test("uses the editor context after links and inside links", () => {
  const afterMarkdownLink = "[site](https://example.com)";
  assert.equal(
    `${afterMarkdownLink}${rewritePastedText(image, afterMarkdownLink)}`,
    `${afterMarkdownLink} ![](${image})`,
  );

  const afterAutolink = "<https://example.com>";
  assert.equal(
    `${afterAutolink}${rewritePastedText(image, afterAutolink)}`,
    `${afterAutolink} ![](${image})`,
  );

  const insideMarkdownLink = "[site](https://example.com/";
  assert.equal(
    `${insideMarkdownLink}${rewritePastedText(image, insideMarkdownLink)}`,
    `${insideMarkdownLink} ![](${image})`,
  );

  const insideBareUrl = "https://example.com/";
  assert.equal(
    `${insideBareUrl}${rewritePastedText(image, insideBareUrl)}`,
    `${insideBareUrl} ![](${image})`,
  );
});

test("separates an image URL from another link in pasted text", () => {
  assert.equal(
    rewritePastedText(`[site](https://example.com)${image}`),
    `[site](https://example.com) ![](${image})`,
  );
  assert.equal(
    rewritePastedText(`<https://example.com>${image}`),
    `<https://example.com> ![](${image})`,
  );
});

test("supports angle-bracket URLs and balanced parentheses", () => {
  const cropped =
    "https://upload.wikimedia.org/wikipedia/commons/7/7f/Usamljeni_jasen_-_panoramio_(cropped).jpg";
  assert.equal(rewritePastedText(`<${cropped}>`), `![](${cropped})`);
  assert.equal(rewritePastedText(cropped), `![](${cropped})`);
});
