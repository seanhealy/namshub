import assert from "node:assert/strict";
import { join } from "node:path";
import { beforeEach, describe, it } from "node:test";
import type { PullRequest } from "./pr-tree.ts";
import {
	buildPullRequest,
	runWithStandInGitHub,
} from "./stand-in-gh.test.support.ts";

const SCRIPT = join(import.meta.dirname, "pr-state.ts");

describe("pr-state", () => {
	let pullRequests: PullRequest[];

	describe("with a PR based on the default branch", () => {
		beforeEach(() => {
			pullRequests = [buildPullRequest({ number: 1, baseRefName: "main" })];
		});

		it("leaves the stacked label off", () => {
			assert.deepEqual(labelChanges(pullRequests, 1), []);
		});
	});

	describe("with a PR based on an integration branch no open PR heads", () => {
		beforeEach(() => {
			pullRequests = [
				buildPullRequest({ number: 1, baseRefName: "staging" }),
				buildPullRequest({
					number: 2,
					headRefName: "feat/other",
					baseRefName: "staging",
				}),
			];
		});

		it("leaves the stacked label off", () => {
			assert.deepEqual(labelChanges(pullRequests, 1), []);
		});

		it("removes a stacked label it already has", () => {
			pullRequests[0] = buildPullRequest({
				number: 1,
				baseRefName: "staging",
				labels: ["🚧 working", "🥞 stacked"],
			});

			assert.deepEqual(labelChanges(pullRequests, 1), [
				["removed", "🥞 stacked"],
			]);
		});
	});

	describe("with a PR based on another open PR's head branch", () => {
		beforeEach(() => {
			pullRequests = [
				buildPullRequest({ number: 1, headRefName: "feat/base" }),
				buildPullRequest({
					number: 2,
					headRefName: "feat/top",
					baseRefName: "feat/base",
				}),
			];
		});

		it("adds the stacked label", () => {
			assert.deepEqual(labelChanges(pullRequests, 2), [
				["added", "🥞 stacked"],
			]);
		});

		it("says which branch it is stacked on", () => {
			assert.match(
				runState(pullRequests, 2).stdout,
				/^stacked on feat\/base$/m,
			);
		});
	});
});

function labelChanges(pullRequests: PullRequest[], number: number) {
	return runState(pullRequests, number)
		.calls.filter((call) => call.labelableId)
		.map((call) => [
			call.query?.includes("addLabelsToLabelable") ? "added" : "removed",
			call["labelIds[]"],
		]);
}

function runState(pullRequests: PullRequest[], number: number) {
	return runWithStandInGitHub(pullRequests, [
		SCRIPT,
		String(number),
		"--repo",
		"owner/repo",
	]);
}
