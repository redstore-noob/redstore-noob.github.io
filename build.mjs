// Cloudflare Pages 构建步骤：把站点静态文件收集到 dist/ 作为构建输出目录。
import { cp, mkdir, rm } from "node:fs/promises";

const files = ["index.html", "download.html", "plugins.html", "changelog.html"];
const dirs = ["assets"];
const outDir = "dist";

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

for (const file of files) {
  await cp(file, `${outDir}/${file}`);
}
for (const dir of dirs) {
  await cp(dir, `${outDir}/${dir}`, { recursive: true });
}

console.log(`[build] 已生成构建输出目录 ${outDir}`);
