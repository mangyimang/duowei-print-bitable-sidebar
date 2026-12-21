import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const webpackConfig = () => readFileSync("webpack.config.cjs", "utf8");
const htmlTemplate = () => readFileSync("index.html", "utf8");

test("production entry and async scripts use content hashes", () => {
  const source = webpackConfig();

  assert.match(source, /filename:\s*"assets\/\[name\]\.\[contenthash:8\]\.js"/);
  assert.match(source, /chunkFilename:\s*"assets\/\[name\]\.\[contenthash:8\]\.js"/);
  assert.match(source, /clean:\s*true/);
});

test("the HTML entry requests cache revalidation", () => {
  const source = htmlTemplate();

  assert.match(source, /http-equiv="Cache-Control" content="no-cache, must-revalidate"/);
  assert.match(source, /http-equiv="Pragma" content="no-cache"/);
  assert.match(source, /http-equiv="Expires" content="0"/);
});
