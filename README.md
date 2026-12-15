# Felix

Felix is a Next.js task planner that turns a plain-language request into an actionable task draft. It can add, list, complete, reopen, and delete tasks, and uses an OpenAI-compatible task-drafting flow when an API key is configured.

## Features

- Draft multiple tasks from natural-language text.
- Extract common relative and explicit due dates.
- Review and approve drafts before saving them.
- Mark tasks open or done.
- Delete saved tasks.
- Use a local JSON store for development or PostgreSQL in production.
- Fall back to local task extraction if AI drafting is unavailable.

## Requirements

- Node.js 20.9 or newer
- npm
- PostgreSQL only for production storage

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the development server:

   ```bash
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000).

No database or environment variables are required for local development. Approved tasks are stored in `.local-data/tasks.json`.

### Optional AI drafting

Create a `.env.local` file in the project root to enable OpenAI task drafting:

```dotenv
OPENAI_API_KEY=your-api-key
OPENAI_MODEL=gpt-4o-mini
```

`OPENAI_MODEL` is optional. If `OPENAI_API_KEY` is missing or the request fails, Felix automatically falls back to local task extraction.

## Production database setup

Set the PostgreSQL connection string in the runtime environment:

```dotenv
DATABASE_URL=postgresql://user:password@host:5432/database
```

Apply the Drizzle schema:

```bash
npx drizzle-kit push
```

The migration command reads the PostgreSQL configuration in `drizzle.config.ts`. Update that file or provide the matching database credentials through `DATABASE_URL` before applying the schema.

In production (`NODE_ENV=production`), task operations read from and write to PostgreSQL. The `tasks` table stores a UUID, title, optional due date, status (`open` or `done`), and timestamps.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Run the production build |
| `npm run lint` | Run ESLint |

Before deploying, run:

```bash
npm run lint
npm run build
```

## API routes

- `GET /api/health` - Check database connectivity.
- `GET /api/tasks` - List up to 100 saved tasks.
- `POST /api/tasks` - Save approved task drafts.
- `POST /api/tasks/draft` - Draft tasks from a plain-language prompt.
- `PATCH /api/tasks/:id` - Change a task status.
- `DELETE /api/tasks/:id` - Delete a task.

## Project structure

```text
src/
  app/
    page.tsx               # Task planner page
    task-planner.tsx       # Client-side planner UI
    api/
      health/route.ts      # Database health check
      tasks/route.ts       # List and create tasks
      tasks/draft/route.ts # AI/local task drafting
      tasks/[id]/route.ts  # Update and delete a task
  db/
    index.ts               # PostgreSQL pool and Drizzle client
    schema.ts              # Task table schema
  lib/
    task-storage.ts        # Local JSON and PostgreSQL storage
    tasks.ts               # Task validation and local extraction
```

## Deploy

Build and start Felix with Node.js:

```bash
npm run build
npm run start
```

Set `DATABASE_URL` and, if AI drafting is required, `OPENAI_API_KEY` in the deployment environment. Felix can be deployed to Vercel or another Next.js-compatible Node.js host. For a self-hosted deployment, expose port `3000` or configure the platform's port mapping.
