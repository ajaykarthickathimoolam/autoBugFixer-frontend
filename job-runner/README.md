# CodeHealer job-runner

Server-side worker for the CodeHealer web stack. It clones the target service repo, asks the model for a plan and a fix, runs build and test commands, runs security scans, and opens a review-only GitHub pull request. It does not merge.

This folder is one service. Clone the full repository, not this folder alone:

https://github.com/ajaykarthickathimoolam/codehealer

The backend calls this worker on port `4100`. Start it with the rest of the stack from the repository root:

```bash
cp .env.example .env
docker compose up --build
```

A real fix needs more memory than a small 1 GB machine. The worker compiles the target project and runs the model in the same job.

For a fix against a repo that is already on the developer laptop, use the [CLI](../cli/README.md) instead.

See the [root README](../README.md).
