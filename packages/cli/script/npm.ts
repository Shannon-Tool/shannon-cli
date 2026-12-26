#!/usr/bin/env bun
/**
 * Turns release archives into npm packages.
 *   bun run script/npm.ts <folder with shannon-<target>.tar.gz|zip> <version> <output folder>
 * Everything is published under one name: `shannon-ai@1.0.0` is the launcher, `shannon-ai@1.0.0-linux-x64` the program
 * for one system. The launcher lists the programs as optional dependencies, and npm installs the one that fits.
 */
import { $ } from "bun"
import { chmod, cp, mkdir, rm } from "node:fs/promises"
import path from "node:path"

const [archives, version, output] = Bun.argv.slice(2).map((value, index) => (index === 1 ? value : path.resolve(value)))
if (!archives || !version || !output) throw new Error("Usage: npm.ts <archives> <version> <output>")
const cli = path.resolve(import.meta.dir, "..")
const root = path.resolve(cli, "../..")

// `archive` differs where one download has to run on every processor: npm can't ask for AVX2.
const targets = [
  { name: "darwin-arm64", os: "darwin", cpu: "arm64" },
  { name: "darwin-x64", os: "darwin", cpu: "x64" },
  { name: "linux-arm64", os: "linux", cpu: "arm64", libc: "glibc" },
  { name: "linux-arm64-musl", os: "linux", cpu: "arm64", libc: "musl" },
  { name: "linux-x64", os: "linux", cpu: "x64", libc: "glibc", archive: "linux-x64-baseline" },
  { name: "linux-x64-musl", os: "linux", cpu: "x64", libc: "musl", archive: "linux-x64-baseline-musl" },
  { name: "windows-arm64", os: "win32", cpu: "arm64" },
  { name: "windows-x64", os: "win32", cpu: "x64" },
]
const shared = {
  description: "SHANNON, the coding agent for your terminal",
  license: "MIT",
  homepage: "https://shannon-ai.com",
  repository: { type: "git", url: "git+https://github.com/Shannon-Tool/shannon-cli.git" },
  bugs: "https://github.com/Shannon-Tool/shannon-cli/issues",
  author: "SHANNON LAB LLC (https://shannon-ai.com)",
}

await rm(output, { recursive: true, force: true })
const pack = async (name: string, manifest: object) => {
  const directory = path.join(output, name)
  for (const text of ["LICENSE", "NOTICE"]) await cp(path.join(root, text), path.join(directory, text))
  await Bun.write(
    path.join(directory, "package.json"),
    JSON.stringify({ name: "shannon-ai", ...shared, ...manifest }, null, 2) + "\n",
  )
  await $`npm pack --silent --pack-destination ${output}`.cwd(directory).quiet()
  await rm(directory, { recursive: true, force: true })
}

for (const target of targets) {
  const archive = path.join(archives, `shannon-${target.archive ?? target.name}`)
  const bin = path.join(output, target.name, "bin")
  await mkdir(bin, { recursive: true })
  const program = target.os === "win32" ? "shannon.exe" : "shannon"
  if (target.os === "win32") await $`unzip -q ${archive}.zip ${program} -d ${bin}`
  else await $`tar -xzf ${archive}.tar.gz -C ${bin} ${program}`
  await chmod(path.join(bin, program), 0o755)
  await Bun.write(
    path.join(output, target.name, "README.md"),
    `The ${target.name} program of [shannon-ai](https://www.npmjs.com/package/shannon-ai). Install that package instead.\n`,
  )
  await pack(target.name, {
    version: `${version}-${target.name}`,
    os: [target.os],
    cpu: [target.cpu],
    ...(target.libc ? { libc: [target.libc] } : {}),
    preferUnplugged: true,
  })
}

const main = path.join(output, "main")
await mkdir(path.join(main, "bin"), { recursive: true })
await cp(path.join(cli, "npm/shannon.js"), path.join(main, "bin/shannon.js"))
await cp(path.join(root, "README.md"), path.join(main, "README.md"))
await pack("main", {
  version,
  bin: { shannon: "bin/shannon.js" },
  engines: { node: ">=18" },
  keywords: ["shannon", "shannon-ai", "ai", "coding-agent", "cli", "terminal", "tui", "agent", "mcp", "llm"],
  optionalDependencies: Object.fromEntries(
    targets.map((target) => [`shannon-ai-${target.name}`, `npm:shannon-ai@${version}-${target.name}`]),
  ),
})
console.log((await Array.fromAsync(new Bun.Glob("*.tgz").scan({ cwd: output }))).toSorted().join("\n"))
