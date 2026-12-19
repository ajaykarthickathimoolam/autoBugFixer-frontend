# CodeHealer frontend

React web app for CodeHealer. It is the browser UI for login, projects, tickets, job review, and admin settings.

This folder is only the UI. Cloning it by itself does not start the backend, job-runner, or database.

Clone the full repository:

https://github.com/ajaykarthickathimoolam/codehealer

```bash
cp .env.example .env
docker compose up --build
```

Then open `http://localhost:5173`.

For local frontend development against a backend already running on port 8080:

```bash
cd frontend
npm install
npm run dev
```

See the [root README](../README.md).
