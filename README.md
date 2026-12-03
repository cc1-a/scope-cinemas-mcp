# ScopeMCP by Syncravix — Scope Cinemas Seat-Checker MCP Server

Built by **[Syncravix](https://www.syncravix.com/)** — *AI assistants for repetitive employee work.* (`syncravix@gmail.com`)

A **read-only** Model Context Protocol (MCP) server for checking movie listings, showtimes, live seat counts, LKR ticket pricing, and contiguous/adjacent seat availability across **Scope Cinemas** (Sri Lanka).

> **Read-Only Guarantee:** This server only queries public movie pages, showtime listings, and the `getSeatplanAction` seat-map endpoint. It **never** calls `addSeatsAction`, `addConcessionsAction`, or any `/payment/*` endpoint, and never locks seats or places bookings. Every showtime response provides a direct `booking_url` and step-by-step `selectionInstructions` for completing the booking yourself on `scopecinemas.com`.

## Live Hosted Demo & Remote `/mcp` Endpoint

- **Built by:** [Syncravix](https://www.syncravix.com/) (`syncravix@gmail.com`)
- **Landing Page & Interactive Setup:** `https://scope-cinemas-mcp.vercel.app/`
- **Stateless Streamable HTTP MCP Endpoint:** `https://scope-cinemas-mcp.vercel.app/mcp`
- **GitHub Repository:** [cc1-a/scope-cinemas-mcp](https://github.com/cc1-a/scope-cinemas-mcp)
- **Agent Skill (`SKILL.md`):** [SKILL.md on GitHub](https://github.com/cc1-a/scope-cinemas-mcp/blob/main/SKILL.md) (also served at `/SKILL.md`)

### Remote `/mcp` Setup by AI Client

Different MCP clients use different config keys (`serverUrl` vs `mcp-remote` vs `url` vs `httpUrl`):

#### Antigravity (`mcp_config.json`) — uses `serverUrl`

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "serverUrl": "https://scope-cinemas-mcp.vercel.app/mcp"
    }
  }
}
```

#### Claude Desktop (`claude_desktop_config.json`) & Claude Web

Claude Desktop uses `mcp-remote` over stdio (`%APPDATA%\Claude\claude_desktop_config.json` on Windows, `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://scope-cinemas-mcp.vercel.app/mcp"
      ]
    }
  }
}
```

For **Claude Web / Pro**, go to **Settings → Connectors → Add custom connector** and enter `https://scope-cinemas-mcp.vercel.app/mcp`.

#### Cursor (`.cursor/mcp.json`) — uses `url`

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "url": "https://scope-cinemas-mcp.vercel.app/mcp"
    }
  }
}
```

#### Claude Code (CLI)

```bash
claude mcp add --transport http scope-cinemas https://scope-cinemas-mcp.vercel.app/mcp
```

#### VS Code (`.vscode/mcp.json`) — uses `servers` + `type: "http"`

```json
{
  "servers": {
    "scope-cinemas": {
      "type": "http",
      "url": "https://scope-cinemas-mcp.vercel.app/mcp"
    }
  }
}
```

#### Gemini CLI (`~/.gemini/settings.json`) — uses `httpUrl`

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "httpUrl": "https://scope-cinemas-mcp.vercel.app/mcp"
    }
  }
}
```

#### ChatGPT

Enable **Developer Mode** in **Settings → Apps & Connectors → Create**, and paste `https://scope-cinemas-mcp.vercel.app/mcp` as the MCP Server URL.

## Ready-to-Use Prompt

Paste this prompt into Claude, ChatGPT, or Cursor after connecting the `scope-cinemas` MCP server:

```text
You have access to the read-only "scope-cinemas" MCP tools (list_movies, get_movie_showtimes, check_showtime_seats, check_movie_availability, find_available_shows).

When I ask about movies, showtimes, or seat availability at Scope Cinemas (Sri Lanka):
1. Use check_movie_availability (for a specific movie) or find_available_shows (for open-ended queries like "IMAX tonight") to check live seat maps.
2. Clearly distinguish SOLD OUT shows from AVAILABLE / LIMITED shows, including exact remaining seat counts, adjacent seat rows/blocks (e.g. 4 together in Row G), and LKR ticket prices.
3. Never attempt to hold or book seats—always include the direct scopecinemas.com/movies/<slug>/showtimes booking_url and selectionInstructions so I can pick seats and check out directly.
```

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm**
- **Git** (for local cloning)

## Windows Local Setup (PowerShell)

1. Install Node.js 20+ LTS and Git if not already installed:

```powershell
winget install OpenJS.NodeJS.LTS Git.Git
```

2. Clone, install dependencies, build, and run a CLI smoke test:

```powershell
git clone https://github.com/cc1-a/scope-cinemas-mcp.git "$env:USERPROFILE\scope-cinemas-mcp"
cd "$env:USERPROFILE\scope-cinemas-mcp"
npm install
npm run build
node dist\index.js --cli list_movies '{"status":"now_showing"}'
```

3. Add to Claude Desktop (`%APPDATA%\Claude\claude_desktop_config.json`) or Antigravity `mcp_config.json` (replace `YOUR_NAME` with your Windows username):

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "command": "node",
      "args": [
        "C:\\Users\\YOUR_NAME\\scope-cinemas-mcp\\dist\\index.js"
      ]
    }
  }
}
```

## Install & Build (macOS / Linux)

```bash
npm install
npm run build
```

Run the test suite:

```bash
npm test
```

## Quick CLI Smoke Test (No MCP Host Required)

You can invoke any registered tool directly from the terminal using `--cli <tool_name> [json_args]`:

```bash
# 1. List currently showing movies
node dist/index.js --cli list_movies '{"status":"now_showing"}'

# 2. Get showtimes for a movie (supports fuzzy title or slug, plus date/location/experience filters)
node dist/index.js --cli get_movie_showtimes '{"slug_or_query":"zootopia","date":"tomorrow","location":"CCC"}'

# 3. Check seat availability across active sessions for a movie
node dist/index.js --cli check_movie_availability '{"slug_or_query":"zootopia","min_seats":2,"min_adjacent_seats":2}'

# 4. Inspect one specific showtime seat map & LKR pricing
node dist/index.js --cli check_showtime_seats '{"slug":"teardrop-nation-episodes-1-2","session_id":67499,"cinema_id":"CCC","min_adjacent_seats":4}'

# 5. Cross-movie finder (e.g. "Is anything available in IMAX today?")
node dist/index.js --cli find_available_shows '{"experience":"IMAX","min_seats":2}'
```

## Running the MCP Server (Stdio Transport)

By default (without `--cli`), `dist/index.js` starts an MCP server over `stdin`/`stdout` (diagnostic logs are written strictly to `stderr` so `stdout` stays clean JSON-RPC):

```bash
npm start
# or:
node dist/index.js
```

## MCP Client Configuration

### `mcp_config.json` (Antigravity / Cursor / Windsurf / Generic MCP Clients)

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "command": "node",
      "args": [
        "/mnt/Disk0_Vol1/Amodh Gunawardana/SYNCRAVIX/Scope/dist/index.js"
      ]
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "command": "node",
      "args": [
        "/mnt/Disk0_Vol1/Amodh Gunawardana/SYNCRAVIX/Scope/dist/index.js"
      ]
    }
  }
}
```

## Registered MCP Tools

### 1. `list_movies`
Search and list **Now Showing**, **Exclusive**, and **Coming Soon** movies.
- **Inputs:**
  - `query` (string, optional): Match title, slug, genre, language, format, or location.
  - `status` (`"now_showing" | "coming_soon" | "exclusive" | "all"`, optional)
  - `location` (string, optional): Cinema/location filter (e.g. `CCC`, `Colombo City Centre`, `Havelock`, `Colpetty`, `Kiribathgoda`).
  - `language` (string, optional): Language filter (e.g. `English`, `Sinhala`, `Tamil`).
  - `genre` (string, optional): Genre filter.
  - `force_refresh` (boolean, optional): Bypass the 5-minute movies cache.
- **Returns:** `total`, `movies[]` (with `title`, `slug`, `status`, `ticketing_open`, `formats`, `languages`, `locations`, `showtimes_url`, `booking_url`).

### 2. `get_movie_showtimes`
Fast metadata lookup of showtimes for a movie (does not fetch individual seat plans).
- **Inputs:**
  - `slug_or_query` (string, required): Movie slug or partial title.
  - `date` (string, optional): `"today"`, `"tomorrow"`, `"YYYY-MM-DD"`, or `"Dec 04"`.
  - `location` (string, optional): Cinema/location filter.
  - `experience` (string, optional): e.g. `IMAX`, `Dolby Atmos`, `Gold Class`, `2D`, `3D`.
  - `include_closed` (boolean, optional): Include past/closed sessions (`status: false`).
  - `force_refresh` (boolean, optional): Bypass the 2-minute showtimes cache.
- **Returns:** `movie`, `total_sessions`, `open_sessions`, `grouped_by_date` (date → cinema → experience → sessions with `session_id`, `cinema_id`, `booking_url`, `selectionInstructions`).

### 3. `check_showtime_seats`
Inspect live seat counts, pricing, and adjacent seat blocks for a single showtime.
- **Inputs:**
  - `slug` (string, required): Movie slug.
  - `session_id` (integer, required): `session_id` from `get_movie_showtimes`.
  - `cinema_id` (string, required): `cinema_id` (e.g. `CCC`, `HCM`).
  - `min_adjacent_seats` (integer, optional, default `2`): Minimum contiguous seats to highlight.
  - `include_seat_map` (boolean, optional, default `false`): Include full row-by-row seat grid.
  - `force_refresh` (boolean, optional): Bypass the 45-second seat-plan cache.
- **Returns:** `availability_status` (`SOLD_OUT` | `LIMITED` | `AVAILABLE`), `is_sold_out`, `available_seats`, `occupied_seats`, `unavailable_seats`, `total_seats`, `occupancy_percent`, `consecutive_seats` (`max_consecutive_seats`, `adjacent_blocks`), per-area LKR pricing (`adult_price_lkr`, `child_price_lkr`, `free_seats_by_row`), `booking_url`, and `selectionInstructions`.

### 4. `check_movie_availability`
Main availability check across active showtimes for a movie—ideal for answering *"Is everything booked?"* or *"Are there 4 seats together tonight at CCC?"*.
- **Inputs:**
  - `slug_or_query` (string, required)
  - `date`, `location`, `experience` (strings, optional)
  - `min_seats` (integer, optional, default `1`)
  - `min_adjacent_seats` (integer, optional)
  - `only_available` (boolean, optional, default `false`)
  - `max_sessions_to_check` (integer, optional, default `15`, max `30`)
  - `include_seat_map` (boolean, optional, default `false`)
  - `force_refresh` (boolean, optional)
- **Returns:** `summary` (`headline`, `available_count`, `limited_count`, `sold_out_count`, `all_checked_sold_out`), per-session seat/price/adjacent details, `booking_url`, and `selectionInstructions`.

### 5. `find_available_shows`
Cross-movie availability search for questions like *"Is anything available in IMAX tonight?"*.
- **Inputs:**
  - `date`, `location`, `experience`, `movie_query` (strings, optional)
  - `min_seats` (integer, optional, default `1`)
  - `min_adjacent_seats` (integer, optional)
  - `max_movies` (integer, optional, default `6`, max `15`)
  - `max_sessions_per_movie` (integer, optional, default `4`, max `10`)
  - `force_refresh` (boolean, optional)
- **Returns:** `summary` (`headline`, `movies_evaluated`, `sessions_checked`, `matching_shows_count`, `sold_out_count`) and matching `shows[]` ranked by availability with `booking_url` and `selectionInstructions`.

## Project Structure

- `src/client/*` — Scope Cinemas HTTP client, Next.js App Router `__next_f` / RSC `text/x-component` parsers, and dynamic `getSeatplanAction` ID discovery with stale-action retry.
- `src/services/*` — TTL caching (`cache.ts`), seat-plan analyzer with adjacent seat block detection & LKR pricing (`seat-analyzer.ts`), and fuzzy movie/cinema/experience/date availability service (`availability-service.ts`).
- `src/mcp/tools.ts` — Zod schemas, MCP `registerTool` wiring, and CLI execution helper.
- `src/index.ts` — Stdio MCP transport entrypoint and `--cli` test runner.
- `tests/*` — Unit and live MCP stdio integration tests.
