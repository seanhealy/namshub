# namshub

The shared rules and skills for The Operator's repos. `core.md` is synced into
each repo's `AGENTS.md`, and the skills in `skills/` into its `.claude/skills/`,
where the sync owns every `ns-*` folder. Edit them here, never in the synced
copies.

`ns` is a deliberately short name, against the full-words rule, because skills
are typed by hand often.

To set up a repo, ask the agent working in it:

```
Set up namshub: read `skills/ns-sync/SKILL.md` in `seanhealy/namshub` and follow it.
```

After that, ask for the `ns-sync` skill in the repo to update it. A repo synced
before the `ns-` prefix runs the skill's first-time command once. To run the
sync yourself, run `npx github:seanhealy/namshub` from the repo root, with Node 22.18 or later.

`node --test` runs the tests. Each test sits next to the code it tests. Test
files and shared test helpers are any file with `.test.` in its name, with
helpers named `*.test.support.ts`, and the sync leaves them out of the skills
it copies.

## Extending a Shared Skill

A repo adds to a shared skill's file in `.claude/extensions/`, at the same path
the file has here, `ns-` prefix and all: additions to
`skills/ns-pr-review/SKILL.md` go in
`.claude/extensions/skills/ns-pr-review/SKILL.md`. The sync never touches
`.claude/extensions/`, and an extension loads only with the skill it extends.

The skill's `SKILL.md` ends with an `@` line for each of its files that takes
an extension. Only `SKILL.md` follows them: in a file the skill links to, an
`@` line is plain text.

```markdown
@.claude/extensions/skills/<name>/SKILL.md
@.claude/extensions/skills/<name>/BRIEFS.md
```

When the repo has no extension, the line is skipped without an error. Add the
line to a shared file when a repo needs it, not before.
