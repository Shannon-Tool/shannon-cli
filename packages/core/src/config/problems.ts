import { readFile } from "node:fs/promises"
import path from "node:path"
import { ConfigDiscovery } from "./discovery.js"
import { ConfigNormalize } from "./normalize.js"
import { parse, printParseErrorCode, type ParseError } from "jsonc-parser"

/**
 * What the server skips in the settings files that apply to a directory. It carries on without the parts it can't read,
 * and a permission rule that silently doesn't count is worse than one that was never written.
 */
export async function settingsProblems(directory: string, globalConfig: string) {
  const files = [
    globalConfig,
    ...parents(path.resolve(directory)).flatMap((dir) => [dir, path.join(dir, ".shannon")]),
  ].flatMap((dir) => ConfigDiscovery.names.map((name) => path.join(dir, name)))
  const problems = await Promise.all(
    [...new Set(files)].map(async (file) => {
      const text = await readFile(file, "utf8").catch(() => undefined)
      return text === undefined ? [] : inspect(text).map((problem) => `${file}: ${problem}`)
    }),
  )
  return problems.flat()
}

function inspect(text: string) {
  const errors: ParseError[] = []
  const input: unknown = parse(text, errors, { allowTrailingComma: true })
  const first = errors[0]
  if (first) {
    const line = text.slice(0, first.offset).split("\n").length
    return [`not valid JSON (line ${line}: ${printParseErrorCode(first.error)}), so none of it is used`]
  }
  return ConfigNormalize.normalize(input)
    .diagnostics.filter((diagnostic) => diagnostic.kind === "invalid")
    .map((diagnostic) => `"${diagnostic.path.join(".")}" is not valid and is not used`)
}

function parents(directory: string): string[] {
  const parent = path.dirname(directory)
  return parent === directory ? [directory] : [directory, ...parents(parent)]
}
