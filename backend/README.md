# CodeHealer backend

Spring Boot API for the CodeHealer web app. It stores projects and jobs, talks to Jira or Zoho Sprints, and sends approved fix jobs to the job-runner.

This folder is one service. Clone the full repository, not this folder alone:

https://github.com/ajaykarthickathimoolam/codehealer

Start the whole web stack from the repository root:

```bash
cp .env.example .env
docker compose up --build
```

The API listens on `http://localhost:8080`. Health check: `http://localhost:8080/actuator/health`.

See the [root README](../README.md) for login, Jira, model keys, and the local CLI.
