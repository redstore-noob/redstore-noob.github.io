// Cloudflare Pages 构建步骤：把站点静态文件收集到 dist/ 作为构建输出目录。
// 根目录下所有 .html 都会自动进入构建（以 _ 开头的按 Pages 约定视为局部文件，不发布）。
import { cp, mkdir, readdir, rm } from "node:fs/promises";

const outDir = "dist";
const pages = (await readdir(".", { withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name.endsWith(".html") && !entry.name.startsWith("_"))
  .map((entry) => entry.name);

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

for (const page of pages) {
  await cp(page, `${outDir}/${page}`);
}
await cp("assets", `${outDir}/assets`, { recursive: true });

console.log(`[build] ${outDir} 已生成，包含页面：${pages.join(", ")}`);
