<!--
  Built-in skill. Name and description are registered in code at
  packages/core/src/plugin/skill.ts. The body below becomes the skill's
  content.
-->

# Report a SHANNON problem

Use this skill when the user wants to report a problem with SHANNON. Turn it
into a short report our support team can act on.

## Workflow

1. Ask only for details needed to understand or repeat the problem.
2. Ask the user to run `shannon --version` and `shannon upgrade` if the version
   below may be old, and check whether it still happens.
3. Write the report in the format below to a file, show it, and let the user
   change it. Never put keys, tokens, private code or file contents in it.
4. Tell the user to send it from <https://shannon-ai.com/support>. Don't send or
   publish anything yourself.

SHANNON writes logs to `shannon.log` in the log directory named in the
diagnostics below. Quote only the lines about the problem.

## Report format

- What happened, and what was expected
- Steps to repeat it
- Version, system, terminal, model
- Log lines, if any
