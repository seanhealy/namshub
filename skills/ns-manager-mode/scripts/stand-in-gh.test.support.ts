import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LABELS } from "./labels.ts";
import type { PullRequest } from "./pr-tree.ts";

export function buildPullRequest(
	overrides: Partial<Omit<PullRequest, "labels">> & { labels?: string[] },
): PullRequest {
	const { labels = ["🚧 working"], ...rest } = overrides;
	const number = rest.number ?? 1;
	return {
		id: `PR_${number}`,
		number,
		title: `PR ${number}`,
		url: `https://github.com/owner/repo/pull/${number}`,
		baseRefName: "main",
		headRefName: "feat/one",
		isDraft: false,
		mergeable: "MERGEABLE",
		author: { login: "someone" },
		body: "",
		...rest,
		labels: labels.map((name) => ({ name })),
	};
}

// Runs node with a stand-in `gh` first on the PATH. It lists the PRs given,
// answers a read of one PR with its edited body if it has one (each label's id
// is its name), refuses the write to the refused PR id, and logs each call's
// command and variables for `calls`.
export function runWithStandInGitHub(
	pullRequests: PullRequest[],
	args: string[],
	{
		editedBodies = {},
		refusedWrite,
	}: { editedBodies?: Record<number, string>; refusedWrite?: string } = {},
) {
	const bin = mkdtempSync(join(tmpdir(), "namshub-test-"));
	try {
		writeFileSync(
			join(bin, "stand-in.json"),
			JSON.stringify({
				pullRequests,
				editedBodies,
				refusedWrite,
				repositoryLabels: Object.values(LABELS).map(({ name }) => ({
					id: name,
					name,
				})),
			}),
		);
		writeFileSync(join(bin, "gh"), STAND_IN_GH);
		chmodSync(join(bin, "gh"), 0o755);
		const result = spawnSync("node", args, {
			encoding: "utf8",
			env: {
				...process.env,
				PATH: `${bin}:${process.env.PATH}`,
				NO_COLOR: "1",
			},
		});
		return { ...result, calls: readCalls(bin) };
	} finally {
		rmSync(bin, { recursive: true, force: true });
	}
}

const STAND_IN_GH = [
	"#!/usr/bin/env node",
	'const { appendFileSync, readFileSync } = require("node:fs");',
	"const args = process.argv.slice(2);",
	'const { pullRequests, editedBodies, refusedWrite, repositoryLabels } = JSON.parse(readFileSync(`${__dirname}/stand-in.json`, "utf8"));',
	"const variables = Object.fromEntries(",
	'\targs.filter((arg, index) => ["-f", "-F"].includes(args[index - 1]))',
	'\t\t.map((arg) => [arg.slice(0, arg.indexOf("=")), arg.slice(arg.indexOf("=") + 1)]),',
	");",
	'const command = args.slice(0, 2).join(" ");',
	'appendFileSync(`${__dirname}/calls.jsonl`, JSON.stringify({ command, ...variables }) + "\\n");',
	"const answer = (data) => process.stdout.write(JSON.stringify(data));",
	'if (command === "repo view") {',
	'\tanswer({ defaultBranchRef: { name: "main" } });',
	'} else if (command === "pr list") {',
	"\tanswer(pullRequests);",
	'} else if (variables.query.trim().startsWith("query")) {',
	"\tconst pr = pullRequests.find((pr) => pr.number === Number(variables.number));",
	'\tconst pullRequest = { ...pr, state: "OPEN", body: editedBodies[pr.number] ?? pr.body, labels: { nodes: pr.labels.map(({ name }) => ({ id: name, name })) } };',
	"\tconst openPullRequests = { nodes: pullRequests.map(({ headRefName }) => ({ headRefName })) };",
	"\tanswer({ data: { repository: { pullRequest, openPullRequests, labels: { nodes: repositoryLabels } } } });",
	"} else if (refusedWrite && variables.pullRequestId === refusedWrite) {",
	'\tprocess.stderr.write("write refused\\n");',
	"\tprocess.exit(1);",
	"} else {",
	"\tanswer({ data: { updatePullRequest: { clientMutationId: null } } });",
	"}",
].join("\n");

function readCalls(bin: string): Record<string, string | undefined>[] {
	const log = join(bin, "calls.jsonl");
	return existsSync(log)
		? readFileSync(log, "utf8")
				.trimEnd()
				.split("\n")
				.map((line) => JSON.parse(line))
		: [];
}
