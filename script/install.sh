#!/usr/bin/env bash
# SHANNON command line: installer for Linux, macOS and Git Bash.
#   curl -fsSL https://github.com/Shannon-Tool/shannon-cli/releases/latest/download/install | bash
set -euo pipefail

SITE="${SHANNON_INSTALL_SITE:-https://shannon-ai.com}"
CHANNEL="${SHANNON_INSTALL_CHANNEL:-latest}"
# Set in the copy that comes with a GitHub release: that one downloads from there.
RELEASES="https://github.com/Shannon-Tool/shannon-cli/releases"
INSTALL_DIR="$HOME/.shannon/bin"

if [ -t 1 ]; then MUTED=$'\033[2m'; RED=$'\033[31m'; CRIMSON=$'\033[38;2;255;23;68m'; BOLD=$'\033[1m'; NC=$'\033[0m'
else MUTED=""; RED=""; CRIMSON=""; BOLD=""; NC=""; fi

say() { printf '%s\n' "$*"; }
fail() { printf '%sError:%s %s\n' "$RED" "$NC" "$*" >&2; exit 1; }

usage() {
  cat <<EOF
SHANNON installer

Usage: curl -fsSL https://github.com/Shannon-Tool/shannon-cli/releases/latest/download/install | bash
       curl -fsSL https://github.com/Shannon-Tool/shannon-cli/releases/latest/download/install | bash -s -- [options]

Options:
  -v, --version <version>  Install a specific version
  -b, --binary <path>      Install a program file you already have
      --no-modify-path     Leave the shell's settings file alone
      --no-sign-in         Don't offer to sign in at the end
  -h, --help               Show this help
EOF
}

# Everything runs from main, so a download that breaks off half way runs nothing.
main() {
  local version="${VERSION:-}" binary="" modify_path=true sign_in=true
  while [ $# -gt 0 ]; do
    case "$1" in
      -h|--help) usage; exit 0 ;;
      -v|--version) [ -n "${2:-}" ] || fail "--version needs a version"; version="${2#v}"; shift 2 ;;
      -b|--binary) [ -n "${2:-}" ] || fail "--binary needs a path"; binary="$2"; shift 2 ;;
      --no-modify-path) modify_path=false; sign_in=false; shift ;;
      --no-sign-in) sign_in=false; shift ;;
      *) fail "Unknown option: $1" ;;
    esac
  done
  case "$version" in *[!A-Za-z0-9._-]*) fail "Invalid version: $version" ;; esac

  local os arch
  case "$(uname -s)" in
    Darwin*) os=darwin ;;
    Linux*) os=linux ;;
    MINGW*|MSYS*|CYGWIN*) os=windows ;;
    *) fail "SHANNON does not run on $(uname -s) yet." ;;
  esac
  case "$(uname -m)" in
    x86_64|amd64) arch=x64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) fail "SHANNON does not run on $(uname -m) processors." ;;
  esac
  # A terminal under Rosetta reports an Intel processor on an Apple one.
  if [ "$os" = darwin ] && [ "$arch" = x64 ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then
    arch=arm64
  fi
  # So does Git Bash on Windows for ARM.
  if [ "$os" = windows ] && [ "$arch" = x64 ]; then
    case "$(uname -s) ${PROCESSOR_IDENTIFIER:-}" in *-ARM64*|*" ARM"*) arch=arm64 ;; esac
  fi

  local exe=shannon
  [ "$os" = windows ] && exe=shannon.exe

  WORK="$(mktemp -d "${TMPDIR:-/tmp}/shannon-install.XXXXXX")" || fail "Could not create a temporary folder."
  trap 'rm -rf "$WORK"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  local program
  if [ -n "$binary" ]; then
    [ -f "$binary" ] || fail "No program file at $binary"
    program="$binary"
    version="local file"
  else
    command -v curl >/dev/null 2>&1 || fail "curl is needed."
    command -v tar >/dev/null 2>&1 || fail "tar is needed."
    if [ -z "$version" ]; then
      if [ -n "$RELEASES" ]; then
        # GitHub sends "latest" on to .../tag/v1.2.3
        version="$(curl -fsSLI --retry 2 --connect-timeout 10 -o /dev/null -w '%{url_effective}' "$RELEASES/latest")" ||
          fail "Could not ask GitHub for the current version."
        version="${version##*/v}"
      else
        version="$(curl -fsSL --retry 2 --connect-timeout 10 "$SITE/api/cli/latest?channel=$CHANNEL&format=text")" ||
          fail "Could not ask $SITE for the current version."
      fi
    fi
    case "$version" in ""|*[!A-Za-z0-9._-]*) fail "${RELEASES:-$SITE} gave no usable version." ;; esac

    local target="$os-$arch"
    if [ "$arch" = x64 ] && ! has_avx2 "$os"; then target="$target-baseline"; fi
    if [ "$os" = linux ] && is_musl; then
      target="$target-musl"
      # The program needs the C++ runtime, which Alpine leaves out.
      if ! ls /usr/lib/libstdc++.so.6 >/dev/null 2>&1; then
        fail "SHANNON needs two small system packages here. Run this, then install again: apk add libstdc++ libgcc"
      fi
    fi
    local file="shannon-$target.tar.gz" base="$SITE/api/cli/download/$CHANNEL/$version"
    if [ -n "$RELEASES" ]; then base="$RELEASES/download/v$version"; fi
    say "Installing ${CRIMSON}${BOLD}SHANNON${NC} $version ${MUTED}($target)${NC}"
    curl -fsSL --retry 2 --connect-timeout 10 "$base/SHA256SUMS" > "$WORK/SHA256SUMS" ||
      fail "Version $version is not available."
    local progress=-sS
    [ -t 2 ] && progress=-#
    curl -fL "$progress" --retry 2 --connect-timeout 10 "$base/$file" > "$WORK/$file" ||
      fail "The download of $file failed. Check the connection and the free space in ${TMPDIR:-/tmp}."

    local wanted actual
    wanted="$(awk -v f="$file" '$2 == f { print $1 }' "$WORK/SHA256SUMS")"
    [ -n "$wanted" ] || fail "There is no build for $target in version $version."
    actual="$(sha256 "$WORK/$file")"
    [ "$wanted" = "$actual" ] || fail "The download is damaged (its checksum does not match). Nothing was installed."
    tar -xzf "$WORK/$file" -C "$WORK"
    program="$WORK/$exe"
    [ -f "$program" ] || fail "The download holds no $exe."
  fi

  mkdir -p "$INSTALL_DIR"
  # Copy beside the old program, then rename: a running SHANNON keeps its own file.
  cp "$program" "$INSTALL_DIR/.$exe.new"
  chmod 755 "$INSTALL_DIR/.$exe.new"
  if [ "$os" = windows ] && [ -f "$INSTALL_DIR/$exe" ]; then
    rm -f "$INSTALL_DIR/$exe" 2>/dev/null || fail "Close SHANNON first, then install again."
  fi
  mv -f "$INSTALL_DIR/.$exe.new" "$INSTALL_DIR/$exe"
  [ -f "$WORK/LICENSE" ] && cp "$WORK/LICENSE" "$HOME/.shannon/LICENSE"
  "$INSTALL_DIR/$exe" --version >/dev/null 2>&1 || fail "SHANNON was installed but does not start. Run $INSTALL_DIR/$exe --version to see why, and tell us at $SITE/support."

  local reload=""
  case ":$PATH:" in
    *":$INSTALL_DIR:"*) ;;
    *) reload=true; [ "$modify_path" = true ] && add_to_path ;;
  esac
  if [ "${GITHUB_ACTIONS:-}" = true ] && [ -n "${GITHUB_PATH:-}" ]; then echo "$INSTALL_DIR" >> "$GITHUB_PATH"; fi

  say ""
  say "${CRIMSON}${BOLD}SHANNON${NC} is installed: $INSTALL_DIR/$exe"
  if [ -n "$reload" ] && [ "$modify_path" = true ]; then
    say "${MUTED}Open a new terminal, or run this in the current one:${NC}"
    say "  export PATH=\"\$HOME/.shannon/bin:\$PATH\""
  fi

  # Piped into bash, the script itself is stdin: ask the person through the terminal.
  if [ "$sign_in" = true ] && [ -z "${CI:-}" ] && [ -z "${SHANNON_API_KEY:-}" ] && [ -t 1 ] && { : < /dev/tty; } 2>/dev/null; then
    local answer=""
    printf '\nSign in now? [Y/n] ' > /dev/tty
    read -r answer < /dev/tty || answer=n
    case "$answer" in
      ""|y|Y|yes|Yes) "$INSTALL_DIR/$exe" auth login < /dev/tty || say "You can sign in later with: shannon auth login" ;;
    esac
  fi
  say ""
  say "Start it in any project:"
  say "  cd my-project"
  say "  shannon"
  say "${MUTED}Guide: $SITE/docs/cli${NC}"
}

has_avx2() {
  case "$1" in
    linux) grep -qwi avx2 /proc/cpuinfo 2>/dev/null ;;
    darwin) [ "$(sysctl -n hw.optional.avx2_0 2>/dev/null || echo 0)" = 1 ] ;;
    # The build for older processors runs on every one.
    *) return 1 ;;
  esac
}

is_musl() {
  [ -f /etc/alpine-release ] && return 0
  # ldd prints its name on stderr and exits non-zero on musl.
  local about
  about="$(ldd --version 2>&1 || true)"
  case "$about" in *musl*) return 0 ;; esac
  return 1
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum < "$1" | awk '{ print $1 }'
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 < "$1" | awk '{ print $1 }'
  elif command -v openssl >/dev/null 2>&1; then openssl dgst -sha256 < "$1" | awk '{ print $NF }'
  else fail "sha256sum, shasum or openssl is needed to check the download."; fi
}

add_to_path() {
  local shell_name files file="" line candidate
  shell_name="$(basename "${SHELL:-sh}")"
  line="export PATH=\"\$HOME/.shannon/bin:\$PATH\""
  case "$shell_name" in
    zsh) files="${ZDOTDIR:-$HOME}/.zshrc" ;;
    bash) files="$HOME/.bashrc
$HOME/.bash_profile
$HOME/.profile" ;;
    fish) files="${XDG_CONFIG_HOME:-$HOME/.config}/fish/config.fish"; line="fish_add_path \$HOME/.shannon/bin" ;;
    *) files="$HOME/.profile" ;;
  esac
  # A Mac's login shell reads .bash_profile, not .bashrc.
  if [ "$shell_name" = bash ] && [ "$(uname -s)" = Darwin ]; then files="$HOME/.bash_profile"; fi
  while IFS= read -r candidate; do
    if [ -f "$candidate" ]; then file="$candidate"; break; fi
  done <<< "$files"
  [ -n "$file" ] || file="${files%%$'\n'*}"
  if [ -f "$file" ] && grep -Fxq "$line" "$file"; then return 0; fi
  if mkdir -p "$(dirname "$file")" 2>/dev/null && printf '\n# shannon\n%s\n' "$line" 2>/dev/null >> "$file"; then
    say "${MUTED}Added to PATH in $file${NC}"
  else
    say "Add this line to your shell's settings file:"
    say "  $line"
  fi
}

main "$@"
