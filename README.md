# Bloodshot MCP Studio

A separate Streamable HTTP MCP wrapper around the official [Anomaly Bloodshot](https://github.com/anomalyco/bloodshot) source checkout. It is designed for GitHub Codespaces and compatible remote MCP clients.

## MCP tools

- `bloodshot_status` — check whether the source checkout is installed.
- `bloodshot_help` — show official CLI help.
- `list_films` — list runnable example films.
- `catalog_search` — search the Bloodshot API catalog.
- `bloodshot_probe` — inspect runtime capabilities.
- `verify_film` — compile if needed and run deterministic verification.
- `build_film` — compile a film.
- `inspect_film_parameters` — inspect parameters on a built film.
- `render_still` — render one still frame.
- `render_film` — render a movie.

The wrapper calls Bloodshot's documented CLI and compiled-film options. It does not pretend to generate or render content when the upstream command fails.

## Android + GitHub Codespaces

You can perform the setup from an Android browser; the actual compiler and renderer run in the remote Codespace, not on the phone.

1. Open this repository in Codespaces.
2. In the terminal run `git pull` to receive the latest MCP Studio files.
3. Run `npm install`.
4. Run `bash scripts/setup-bloodshot.sh`.
5. Copy `.env.example` to `.env` and set a random `MCP_AUTH_TOKEN` with at least 32 characters. Never commit `.env`.
6. Run `npm run typecheck`.
7. Run `npm start`.
8. Open the Codespaces **Ports** tab. Forward port `8787` and keep it **Private** during testing. The MCP endpoint is the forwarded HTTPS URL ending in `/mcp`. The health endpoint is `/healthz`.

Generate a token in the Codespaces terminal with:

```bash
openssl rand -hex 32
```

If you already created `.env` in this Codespace, keep it. The `git pull` does not overwrite ignored local `.env` files.

## Bloodshot Linux requirements and caveats

Bloodshot is early 0.1.x software and targets Blood 0.0.23. Its Linux build guide specifies Linux x86_64, Clang/C23, Vulkan, glslc, wgpu-native v29.0.1.1, FFmpeg 8.0+ development headers, and additional system libraries.

The setup script installs common packages, clones the upstream source into `vendor/bloodshot`, installs the pinned compiler/workspace packages, and fetches wgpu-native. It reports the FFmpeg version because the standard Codespaces image may ship an older FFmpeg than Bloodshot requires. If the upstream dependency check fails, the MCP server can still start, but build/render tools will not work until the native dependencies are fixed.

Run the upstream dependency check with:

```bash
cd vendor/bloodshot
./scripts/bloodshot setup
```

Then test a small film:

```bash
./scripts/bloodshot list --names
./scripts/bloodshot verify copper_relay
```

## ChatGPT connection

If custom remote MCP connections are enabled for your ChatGPT account/workspace, add a custom MCP server using the forwarded HTTPS URL ending in `/mcp`. Configure the connection's supported bearer-token authentication with the value of `MCP_AUTH_TOKEN`. Keep the Codespaces port private until authentication and client compatibility have been confirmed.

## Hosting limitations

GitHub Codespaces is a development environment, not guaranteed always-on hosting. The endpoint becomes unavailable when the Codespace is stopped, suspended, deleted, or its forwarded port is closed. Included usage is subject to GitHub account quotas.

## Security

- This repository is public. Never commit `.env`, authentication tokens, private footage, or private rendered media.
- Keep port 8787 private while testing.
- Use a unique random token of at least 32 characters.
- CLI arguments are passed without a shell; film IDs, frame IDs, and output paths are validated.
- Rendering consumes compute and writes only into Bloodshot's `target/` directory.
