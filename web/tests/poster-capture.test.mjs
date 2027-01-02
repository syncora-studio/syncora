import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTitleTokens,
  titleSimilarity,
  safePosterUrl,
  isPosterDataUrl,
  POSTER_DATA_URL_MAX,
} from "../scripts/poster-capture.js";

test("normalizeTitleTokens canonicalizes season and quality words", () => {
  assert.deepEqual(normalizeTitleTokens("Black Clover 2nd Season"), ["black", "clover", "2", "season"]);
  assert.deepEqual(normalizeTitleTokens("Black Clover Season 2"), ["black", "clover", "2", "season"]);
  assert.deepEqual(normalizeTitleTokens("Black Clover S2 1080p | Watch online"), ["black", "clover", "2", "season"]);
  assert.deepEqual(normalizeTitleTokens("Black.Clover.2nd.Season.mp4"), ["black", "clover", "2", "season"]);
});

test("titleSimilarity matches the right anime season", () => {
  assert.equal(titleSimilarity("Black Clover 2nd Season", "Black Clover 2nd Season"), 1);
  assert.ok(titleSimilarity("Black Clover 2nd Season", "Black Clover Season 2") >= 0.99);
  assert.ok(titleSimilarity("Black Clover 2nd Season", "Black Clover") < 0.66);
  assert.equal(titleSimilarity("Black Clover 2nd Season", "Black Clover Season 3"), 0);
  assert.ok(titleSimilarity("Black Clover Episode 12", "Black Clover") >= 0.66);
  assert.ok(titleSimilarity("Sintel", "Spirited Away") < 0.66);
});

test("safePosterUrl accepts http URLs and compressed image data URLs only", () => {
  assert.equal(safePosterUrl("https://img.youtube.com/vi/abc/hqdefault.jpg"), "https://img.youtube.com/vi/abc/hqdefault.jpg");
  assert.equal(safePosterUrl("javascript:alert(1)"), "");
  const dataUrl = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";
  assert.equal(isPosterDataUrl(dataUrl), true);
  assert.equal(safePosterUrl(dataUrl), dataUrl);
  assert.equal(isPosterDataUrl("data:text/html;base64,PHNjcmlwdD4="), false);
  assert.equal(safePosterUrl("data:image/jpeg;base64," + "A".repeat(POSTER_DATA_URL_MAX)), "");
});
