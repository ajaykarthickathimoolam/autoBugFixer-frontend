# CodeHealer

CodeHealer turns a Jira or Zoho Sprints bug ticket into a reviewed code change and a GitHub pull request. It does not merge the pull request.

Clone this repository once. It already contains every service:

| Folder | Service | What it does |
| --- | --- | --- |
| `frontend/` | Web app | Login, projects, tickets, job review, and admin settings. Opens at `http://localhost:5173`. |
| `backend/` | Spring Boot API | Users, projects, Jira/Zoho tickets, job status, and approvals. Listens on port `8080`. |
| `job-runner/` | Fix worker | Clones the target repo on the server, runs the model, tests, and security scans, then opens a pull request. Listens on port `4100`. |
| `cli/` | Local `ch` command | Fixes a ticket against a repo that is already cloned on the developer's laptop. |
| `docker-compose.yml` | Full web stack | Starts MongoDB, backend, job-runner, and frontend together. |

You do not need to clone the older separate repositories. Those were split by service:

- `autoBugFixer-frontend`
- `autoBugFixer-backend`
- `autoBugFixer-Job-runner`

## Choose how to run it

**Local CLI.** Use this when the developer already has the project cloned and wants to fix one ticket on their own machine.

**Web stack.** Use this when tickets should arrive from Jira or Zoho, a person reviews the plan in the browser, and the job-runner clones the repo on the server.

## Requirements

- Git
- Node.js 22 or newer
- For the web stack: Docker, and Docker Compose
- For a Java target project: a JDK and Maven on the machine that runs the fix
- A Jira Cloud API token, or Zoho Sprints access for the web stack
- A model key: Azure OpenAI, OpenAI, Claude, or another OpenAI-compatible provider
- GitHub access for the repository being fixed. `gh auth login` is the simplest option for the CLI.

## Local CLI

The CLI reads the local checkout. It does not need MongoDB, the backend, or the job-runner.

```bash
git clone https://github.com/ajaykarthickathimoolam/codehealer.git
cd codehealer/cli
npm install
npm link
ch --version
```

`ch --version` should print `CodeHealer CLI v0.1.0`.

Configure Jira and your own model key once:

```bash
ch init
ch model test
ch tickets
```

`ch init` asks for:

- Jira base URL, for example `https://your-site.atlassian.net`
- Jira email
- Jira API token, created at [Atlassian API tokens](https://id.atlassian.com/manage-profile/security/api-tokens)
- Jira project key, for example `KAN`
- Model provider: `azure`, `openai`, `claude`, `claude-login`, or `openai-compatible`

Secrets are stored only in `~/.codehealer` on that laptop. Each developer uses their own key.

Open the project you want to fix. If you are already inside that repo, the path is optional:

```bash
cd /path/to/your-project
ch open --test "npx tsc --noEmit"
```

Use the test command that project actually uses. Then:

```bash
ch tickets
ch tickets KAN-33
ch fix KAN-33
ch diff
ch pr
```

What the fix does:

1. `ch fix` creates a separate Git worktree and branch `codehealer/<ticket>`.
2. The original checkout is left unchanged, including uncommitted work.
3. The model writes a change plan. The fix starts only after you approve that plan.
4. The configured test command runs in the worktree.
5. `ch pr` shows the changed files and pushes only after you type `yes`.

`ch tickets` lists open tickets assigned to you. If a ticket is unassigned, assign it in Jira or open it directly with `ch tickets KAN-33`.

Other commands:

```bash
ch status
ch test
ch rollback
ch model
ch logout
```

## Web stack

This starts the browser app and the server-side fixer.

```bash
git clone https://github.com/ajaykarthickathimoolam/codehealer.git
cd codehealer
cp .env.example .env
```

Edit `.env` and replace every placeholder. Then:

```bash
docker compose up --build
```

Open `http://localhost:5173` and sign in with `SEED_ADMIN_USERNAME` and `SEED_ADMIN_PASSWORD` from `.env`.

In the app:

1. Open **Admin** and save the model settings. GPT uses the Azure OpenAI endpoint, deployment, API version, and key. Claude uses a Claude API token, or a Claude Code login inside the job-runner.
2. Add a project and connect Jira or Zoho Sprints.
3. Add each service repo, base branch, and build/test command.
4. Review the proposed plan on the job page before the fix is applied.
5. Review the pull request on GitHub. CodeHealer does not merge it.

Useful local ports:

- Frontend: `http://localhost:5173`
- Backend health: `http://localhost:8080/actuator/health`
- Job-runner health: `http://localhost:4100/health`

## What each service needs

- **MongoDB** stores users, projects, jobs, and encrypted settings for the web stack.
- **Backend** is the only service the browser talks to.
- **Job-runner** needs enough memory to clone a repo, run the model, and compile the target project. A 1 GB machine is not enough for a real fix.
- **CLI** needs the target repo, Git, and the model key on the same laptop.
- **Frontend** is only the web UI. Cloning `frontend/` by itself does not start CodeHealer.

## Safety

- The CLI does not edit the developer's current checkout. It works in a sibling worktree.
- The model is not given `.env` files, private keys, or paths outside the worktree.
- A pull request is opened only after confirmation. CodeHealer does not merge.
- Do not commit `.env`, API keys, or `~/.codehealer` credentials.

## Repository layout

```text
codehealer/
  frontend/          React web app
  backend/           Spring Boot API
  job-runner/        Server-side fix worker
  cli/               Local ch command
  docker-compose.yml
  .env.example
```
