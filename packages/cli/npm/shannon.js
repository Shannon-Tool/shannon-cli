#!/usr/bin/env node
// Starts the SHANNON program for this system. npm installs it next to this package as an optional dependency, so no
// install script has to run.
const { spawn } = require("node:child_process")
const { existsSync } = require("node:fs")
const { createRequire } = require("node:module")
const path = require("node:path")

const root = path.dirname(__dirname)
const platform = { darwin: "darwin", linux: "linux", win32: "windows" }[process.platform]
const names = targets().map((target) => `shannon-ai-${target}`)

function targets() {
  if (!platform || !["arm64", "x64"].includes(process.arch)) return []
  const base = `${platform}-${process.arch}`
  if (platform === "windows" && process.arch === "arm64") return [base, "windows-x64"]
  if (platform !== "linux") return [base]
  // A glibc version is only reported where glibc runs this Node.
  const musl = !process.report?.getReport().header.glibcVersionRuntime
  return musl ? [`${base}-musl`, base] : [base, `${base}-musl`]
}

function find() {
  const { resolve } = createRequire(__filename)
  for (const name of names) {
    try {
      const file = path.join(
        path.dirname(resolve(`${name}/package.json`)),
        "bin",
        platform === "windows" ? "shannon.exe" : "shannon",
      )
      if (existsSync(file)) return file
    } catch {}
  }
}

const program = find()
if (!program) {
  console.error(
    names.length === 0
      ? `SHANNON has no build for ${process.platform} ${process.arch}.`
      : "The SHANNON program for this system is missing. Reinstall with optional dependencies: npm install -g shannon-ai@latest --include=optional",
  )
  process.exit(1)
}

const child = spawn(program, process.argv.slice(2), {
  stdio: "inherit",
  env: { ...process.env, SHANNON_NPM_PACKAGE: root },
})
child.on("error", (error) => {
  console.error(error.message)
  process.exit(1)
})
// The terminal sends Ctrl+C to both processes: this one waits for the program to decide.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.on(signal, () => {
    if (signal !== "SIGINT") child.kill(signal)
  })
child.on("exit", (code, signal) => {
  if (!signal) process.exit(code ?? 0)
  process.removeAllListeners(signal)
  process.kill(process.pid, signal)
})
