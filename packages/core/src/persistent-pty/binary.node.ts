export const available = true

export async function resolveBinary() {
  return process.env.SHANNON_PTY_BIN || "opencode-pty"
}
