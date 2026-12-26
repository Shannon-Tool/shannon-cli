import { expect, test } from "bun:test"
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { settingsProblems } from "@shannon/core/config/problems"

test("names every settings file that applies and what in it is not used", async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "settings-")))
  const project = path.join(root, "project")
  const global = path.join(root, "global")
  await mkdir(path.join(project, "src"), { recursive: true })
  await mkdir(global)
  await writeFile(path.join(global, "shannon.jsonc"), '{\n  // fine\n  "permissions": [],\n}\n')
  expect(await settingsProblems(path.join(project, "src"), global)).toEqual([])

  await writeFile(path.join(project, "shannon.json"), '{\n  "model": \n}\n')
  await writeFile(
    path.join(global, "shannon.json"),
    JSON.stringify({ permissions: [{ action: "shell", resource: "*", effect: "aks" }] }),
  )
  const problems = await settingsProblems(path.join(project, "src"), global)
  expect(problems).toHaveLength(2)
  expect(problems[0]).toStartWith(`${path.join(global, "shannon.json")}: "permissions`)
  expect(problems[1]).toBe(
    `${path.join(project, "shannon.json")}: not valid JSON (line 3: ValueExpected), so none of it is used`,
  )
})
