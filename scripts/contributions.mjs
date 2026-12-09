// Writes data/contributions.json: the GitHub contribution calendar (past year and each
// calendar year since the account was created) and pull requests opened on other people's
// repositories. Run daily by .github/workflows/contributions.yml.
//
//   GITHUB_TOKEN=... node scripts/contributions.mjs
//
// On any API failure it exits non-zero without touching the file, so the site keeps the
// last good data.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const LOGIN = process.env.GH_LOGIN || 'tiyaagarwal';
const TOKEN = process.env.GITHUB_TOKEN;
const OUT = new URL('../data/contributions.json', import.meta.url);

if (!TOKEN) {
  console.error('GITHUB_TOKEN is not set; leaving data/contributions.json unchanged.');
  process.exit(1);
}

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'portfolio-contributions' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors.map((e) => e.message).join('; '));
  return json.data;
}

const CALENDAR = `
  query($login: String!, $from: DateTime, $to: DateTime) {
    user(login: $login) {
      createdAt
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      }
    }
  }`;

async function calendar(from, to) {
  const data = await gql(CALENDAR, { login: LOGIN, from, to });
  const cal = data.user.contributionsCollection.contributionCalendar;
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  return { createdAt: data.user.createdAt, total: cal.totalContributions, start: days[0].date, counts: days.map((d) => d.contributionCount) };
}

const PRS = `
  query($q: String!) {
    search(query: $q, type: ISSUE, first: 50) {
      nodes {
        ... on PullRequest {
          title url state merged createdAt mergedAt closedAt additions deletions
          repository { nameWithOwner description stargazerCount owner { login } }
        }
      }
    }
  }`;

async function externalPRs() {
  const data = await gql(PRS, { q: `type:pr author:${LOGIN} -user:${LOGIN} sort:created-desc` });
  return data.search.nodes
    .filter((n) => n && n.repository && n.repository.owner.login.toLowerCase() !== LOGIN.toLowerCase())
    .map((n) => ({
      repo: n.repository.nameWithOwner,
      about: n.repository.description || '',
      stars: n.repository.stargazerCount,
      title: n.title,
      url: n.url,
      state: n.merged ? 'merged' : n.state.toLowerCase(),
      opened: n.createdAt.slice(0, 10),
      closed: (n.mergedAt || n.closedAt || '').slice(0, 10) || null,
      added: n.additions,
      removed: n.deletions,
    }));
}

try {
  const past = await calendar();
  const firstYear = Number(past.createdAt.slice(0, 4));
  const thisYear = new Date().getUTCFullYear();
  const years = [];
  for (let y = thisYear; y >= firstYear; y--) {
    const c = await calendar(`${y}-01-01T00:00:00Z`, `${y}-12-31T23:59:59Z`);
    if (c.total > 0) years.push({ key: String(y), label: String(y), total: c.total, start: c.start, counts: c.counts });
  }
  const out = {
    generated: new Date().toISOString(),
    login: LOGIN,
    ranges: [{ key: 'past', label: 'Past year', total: past.total, start: past.start, counts: past.counts }, ...years],
    prs: await externalPRs(),
  };
  // keep the old timestamp when nothing else changed, so the workflow commits only real updates
  const prev = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
  const same = prev && JSON.stringify({ ...prev, generated: 0 }) === JSON.stringify({ ...out, generated: 0 });
  if (same) out.generated = prev.generated;
  await mkdir(new URL('../data/', import.meta.url), { recursive: true });
  await writeFile(OUT, JSON.stringify(out) + '\n');
  console.log(`past year ${past.total} contributions; ${years.length} calendar years; ${out.prs.length} external PRs`);
} catch (err) {
  console.error(`Could not refresh contributions: ${err.message}`);
  process.exit(1);
}
