import { copyFileSync, mkdirSync, existsSync, readdirSync, renameSync, rmSync, statSync } from "fs";
import { join } from "path";

const outDir = "dist";

async function build() {
  if (existsSync(outDir)) {
    rmSync(outDir, { recursive: true });
  }
  mkdirSync(outDir, { recursive: true });

  const targets = [
    { entry: "src/background/index.ts", out: "background.js" },
    { entry: "src/content/gemini.ts", out: "gemini-content.js" },
    { entry: "src/sidepanel/index.tsx", out: "sidepanel.js" },
  ];

  for (const t of targets) {
    const result = await Bun.build({
      entrypoints: [t.entry],
      outdir: outDir,
      target: "browser",
      minify: false,
    });
    if (!result.success) {
      console.error(`[build] ${t.entry} failed:`, result.logs);
      process.exit(1);
    }
    const built = t.entry.split("/").pop()!.replace(/\.tsx?$/, ".js");
    renameSync(join(outDir, built), join(outDir, t.out));
  }

  const publicDir = "public";
  if (existsSync(publicDir)) {
    copyDirRecursive(publicDir, outDir);
  }

  copyFileSync("src/sidepanel/index.html", join(outDir, "sidepanel.html"));

  console.log(`[build] complete → ${outDir}/`);
}

function copyDirRecursive(src: string, dest: string) {
  for (const entry of readdirSync(src)) {
    const s = join(src, entry);
    const d = join(dest, entry);
    if (statSync(s).isDirectory()) {
      mkdirSync(d, { recursive: true });
      copyDirRecursive(s, d);
    } else {
      copyFileSync(s, d);
    }
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
