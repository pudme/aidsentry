import { spawn } from "node:child_process";
import { readFile, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");
const port = 4320;
const url = `http://127.0.0.1:${port}/`;
const outFile = join(webRoot, ".lighthouse-home.json");

async function waitForHealth(target, attempts = 40) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(target);
      if (res.ok || res.status === 200) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server not ready: ${target}`);
}

function run(cmd, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: "inherit",
      env: { ...process.env, ...env },
      shell: false,
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}`));
    });
  });
}

const server = await preview({
  root: webRoot,
  preview: { host: "127.0.0.1", port, strictPort: true },
});

try {
  await waitForHealth(url);
  const chromePath = chromium.executablePath();
  await run("npx", [
    "--yes",
    "lighthouse@12.8.2",
    url,
    `--chrome-path=${chromePath}`,
    "--only-categories=accessibility,seo",
    "--preset=desktop",
    "--quiet",
    "--output=json",
    `--output-path=${outFile}`,
    "--chrome-flags=--headless --no-sandbox --disable-gpu",
  ]);

  const report = JSON.parse(await readFile(outFile, "utf8"));
  const a11y = report.categories?.accessibility?.score ?? 0;
  const seo = report.categories?.seo?.score ?? 0;
  console.log(`Lighthouse accessibility=${a11y} seo=${seo}`);
  if (a11y < 0.9 || seo < 0.9) {
    throw new Error(`Lighthouse scores below 0.9 (accessibility=${a11y}, seo=${seo})`);
  }
} finally {
  await server.close();
  try {
    await unlink(outFile);
  } catch {
    // ignore
  }
}
