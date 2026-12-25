// Counts work in private repositories too and saves the totals to profile/snapshot.json.
// Run by hand, with your own token:
//
//   GITHUB_TOKEN=$(gh auth token) node profile/snapshot.mjs
//
// The daily workflow only sees public data, and most of the work is private. This
// file holds sums only: no repository, organisation or client names.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { username: login } = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error('snapshot: GITHUB_TOKEN is not set.');
  process.exit(1);
}

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}`);
  const body = await res.json();
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));
  return body.data;
}

const base = await gql(
  `query($prs: String!, $merged: String!) {
    viewer {
      login
      contributionsCollection { contributionYears }
      repositoriesContributedTo(first: 1, includeUserRepositories: true, contributionTypes: [COMMIT, PULL_REQUEST]) { totalCount }
    }
    prs: search(query: $prs, type: ISSUE, first: 1) { issueCount }
    merged: search(query: $merged, type: ISSUE, first: 1) { issueCount }
  }`,
  { prs: `author:${login} is:pr`, merged: `author:${login} is:pr is:merged` },
);
if (base.viewer.login !== login) throw new Error(`token belongs to ${base.viewer.login}, config says ${login}`);

let commits = 0;
const languages = new Map();
for (const year of base.viewer.contributionsCollection.contributionYears) {
  const { viewer } = await gql(
    `query($from: DateTime!, $to: DateTime!) {
      viewer { contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        commitContributionsByRepository(maxRepositories: 100) {
          repository { primaryLanguage { name } }
          contributions { totalCount }
        }
      } }
    }`,
    { from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
  );
  commits += viewer.contributionsCollection.totalCommitContributions;
  for (const r of viewer.contributionsCollection.commitContributionsByRepository) {
    let name = r.repository.primaryLanguage?.name;
    if (!name) continue;
    if (name === 'Blade') name = 'PHP'; // Laravel templates
    languages.set(name, (languages.get(name) ?? 0) + r.contributions.totalCount);
  }
}

const out = {
  takenAt: new Date().toISOString().slice(0, 10),
  totals: { commits, pullRequests: base.prs.issueCount, merged: base.merged.issueCount, repos: base.viewer.repositoriesContributedTo.totalCount },
  languages: [...languages].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
};
await writeFile(path.join(here, 'snapshot.json'), JSON.stringify(out, null, 2) + '\n');
console.log('snapshot:', JSON.stringify(out));
