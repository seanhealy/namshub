import assert from "node:assert/strict";
import { join } from "node:path";
import { beforeEach, describe, it } from "node:test";
import { LABELS } from "./labels.ts";
import {
	buildPullRequest,
	runWithStandInGitHub,
} from "./stand-in-gh.test.support.ts";

const SCRIPT = join(import.meta.dirname, "pr-state.ts");

describe("pr-state", () => {
	describe("setting a state the repo has no label for", () => {
		let result: ReturnType<typeof runScript>;

		beforeEach(() => {
			result = runScript({
				repositoryLabels: [LABELS.stacked.name, LABELS.feature.name],
			});
		});

		it("creates the label from its entry in labels.ts", () => {
			assert.deepEqual(result.created, [
				{
					repositoryId: "REPO_repo",
					name: LABELS.working.name,
					color: LABELS.working.color,
					description: LABELS.working.description,
				},
			]);
		});

		it("adds the new label to the PR", () => {
			assert.deepEqual(result.added, [`LABEL_${LABELS.working.name}`]);
		});

		it("succeeds", () => {
			assert.equal(result.status, 0, result.stderr);
		});
	});

	describe("setting a state the repo has a label for", () => {
		it("creates no label", () => {
			const { created } = runScript({
				repositoryLabels: Object.values(LABELS).map((label) => label.name),
			});

			assert.deepEqual(created, []);
		});
	});

	describe("when the PR needs the stacked label and the repo lacks it", () => {
		it("creates it too", () => {
			const { created } = runScript({
				baseRefName: "other",
				repositoryLabels: [LABELS.working.name, LABELS.feature.name],
			});

			assert.deepEqual(
				created.map(({ name }) => name),
				[LABELS.stacked.name],
			);
		});
	});
});

function runScript({
	baseRefName = "main",
	repositoryLabels,
}: {
	baseRefName?: string;
	repositoryLabels: string[];
}) {
	const result = runWithStandInGitHub(
		[buildPullRequest({ number: 1, baseRefName, labels: [] })],
		[SCRIPT, "--repo", "owner/repo", "1", "working"],
		{ repositoryLabels },
	);
	const mutations = result.calls.filter((call) =>
		call.query?.trim().startsWith("mutation"),
	);
	return {
		...result,
		created: mutations
			.filter((call) => call.query?.includes("createLabel("))
			.map(({ repositoryId, name, color, description }) => ({
				repositoryId,
				name,
				color,
				description,
			})),
		added: mutations
			.filter((call) => call.query?.includes("addLabelsToLabelable("))
			.map((call) => call["labelIds[]"]),
	};
}
