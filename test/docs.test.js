const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("the documentation belongs to this version", () => {
  const { version } = JSON.parse(read("package.json"));
  const minor = version.split(".").slice(0, 2).join(".");
  assert.equal(read("CHANGELOG.md").match(/^## (\S+)/m)[1], version, "CHANGELOG.md starts with the version in package.json");
  assert.ok(read("docs/deployment.md").includes(`blacknl/reelfetch:${version}\``), "docs/deployment.md names the version to pin");
  for (const tag of [version, minor]) assert.ok(read("docs/dockerhub.md").includes(`| \`${tag}\` |`), `docs/dockerhub.md lists the tag ${tag}`);
});

test("every environment variable is documented", () => {
  const guide = read("docs/deployment.md");
  for (const [, name] of read("server.js").matchAll(/process\.env\.([A-Z][A-Z_0-9]+)/g)) {
    assert.ok(guide.includes(`| \`${name}\` |`), `docs/deployment.md describes ${name}`);
  }
});
