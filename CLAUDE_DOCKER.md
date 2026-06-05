# Using Claude Code in Docker

The repo ships a `Dockerfile.claude` and a `claude` Compose service that runs [Claude Code](https://claude.ai/code) inside a Docker container, mounted against the project directory. This lets you run Claude Code without installing Node.js or the CLI locally.

## Prerequisites

An Anthropic API key. Add it to a `.env` file in the project root:

```bash
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env
```

## Starting a session

```bash
docker-compose --profile claude run --rm claude
```

This builds the image (once), mounts the current directory as `/workspace`, and drops you into an interactive Claude Code session. The `--rm` flag removes the container when you exit — the project files on the host are unaffected.

## Resuming work

The same command reopens a session against the current codebase:

```bash
docker-compose --profile claude run --rm claude
```

Claude Code reads the project state from disk each time, so it picks up where development left off.

## How it works

**`Dockerfile.claude`** is a minimal Node 20 Alpine image with the `@anthropic-ai/claude-code` npm package installed globally:

```dockerfile
FROM node:20-alpine
RUN npm install -g @anthropic-ai/claude-code
WORKDIR /workspace
ENTRYPOINT ["claude"]
```

**`docker-compose.yml`** defines the service under the `claude` profile so it is never started accidentally by `docker-compose up`:

```yaml
claude:
  build:
    context: .
    dockerfile: Dockerfile.claude
  container_name: notevault-claude
  working_dir: /workspace
  volumes:
    - .:/workspace          # full project tree is writable
  stdin_open: true
  tty: true
  profiles:
    - claude
```

The `app` dev-stack service and the `claude` service are independent — you can run both at the same time if you want to test changes while Claude Code is still writing them.
