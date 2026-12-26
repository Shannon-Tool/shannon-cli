# Security

## Report a problem

Write to **team@shannon-ai.com** with the subject `SHANNON CLI security report`. Please don't open a public issue. Tell us the version (`shannon --version`), your system, what an attacker can do, and the smallest steps that show it. Leave out keys, private files and other people's data.

Security fixes go into the newest release. Update with `shannon upgrade`.

## What the program can do

SHANNON runs with your rights. It can read and change files and run commands that you could run yourself. Two things keep that in hand:

- **Permissions.** Set each kind of action to `allow`, `ask` or `deny` in `shannon.json`. `--auto` allows everything you have not denied.
- **Your judgment.** Permissions are not a sandbox. For code you don't trust, run SHANNON in a container or a virtual machine.

Instructions hidden in files, web pages or MCP servers can try to steer the agent. Connect only MCP servers and plugins you trust.

## Where data goes

- Messages, and the files and command output read for them, go to the SHANNON API over TLS.
- Your sign-in and sessions are stored on your computer in `~/.local/share/shannon`. The database file is readable by your user only.
- `shannon serve` opens a server. Keep it on this computer unless you have set a password and need it from outside.
