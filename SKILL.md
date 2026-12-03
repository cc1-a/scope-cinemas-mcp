---
name: scope-cinemas-mcp
description: Read-only Scope Cinemas (Sri Lanka) seat-checker skill by Syncravix. Check live movie listings, showtimes, sold-out vs open seat counts, LKR ticket pricing, and contiguous adjacent seats via ScopeMCP, and always return the direct scopecinemas.com booking link.
---

# Scope Cinemas Seat-Checker MCP (`scope-cinemas-mcp`)

Built by **[Syncravix](https://www.syncravix.com/)** — *AI assistants for repetitive employee work.* (`syncravix@gmail.com`)

Use this skill whenever a user asks what is playing at **Scope Cinemas** (Sri Lanka — e.g., Colombo City Centre / CCC, Havelock City Mall / HCM, Liberty by Scope Colpetty, Kiribathgoda), whether a show is sold out, how many seats are left, whether adjacent/together seats exist, or how much tickets cost in LKR.

## Strict Read-Only Rule

- **NEVER attempt to book, hold, lock, or pay for seats.** This MCP server is strictly read-only and never calls `addSeatsAction`, `addConcessionsAction`, or any `/payment/*` endpoint.
- **Always return `booking_url` and `selectionInstructions`** from the tool output so the user can click straight through to `https://www.scopecinemas.com/movies/<slug>/showtimes` and pick their seats manually.
- Quote exact figures from tool responses (`availability_status`, `available_seats`, `total_seats`, `max_consecutive_seats`, `adjacent_blocks`, `adult_price_lkr`, `child_price_lkr`, `show_time`, `theater_name`, `experience_name`). Never guess availability.

## The 5 Read-Only Tools

1. **`list_movies`** — Search and list `now_showing`, `exclusive`, and `coming_soon` movies.
   - Inputs: `query`, `status` (`"now_showing" | "coming_soon" | "exclusive" | "all"`), `location`, `language`, `genre`, `force_refresh`.
   - Returns: `total`, `movies[]` with `title`, `slug`, `status`, `ticketing_open`, `formats`, `languages`, `locations`, `showtimes_url`, `booking_url`.

2. **`get_movie_showtimes`** — Fast metadata lookup of showtimes for a movie (without fetching individual seat maps).
   - Inputs: `slug_or_query` (required), `date` (`"today"`, `"tomorrow"`, `"YYYY-MM-DD"`, or `"Dec 04"`), `location`, `experience` (`IMAX`, `Dolby Atmos`, `Gold Class`, `2D`, `3D`), `include_closed`, `force_refresh`.
   - Returns: `movie`, `total_sessions`, `open_sessions`, `grouped_by_date` with `session_id`, `cinema_id`, `booking_url`, and `selectionInstructions`.

3. **`check_showtime_seats`** — Inspect live seat counts, LKR pricing by area, and contiguous adjacent seat blocks for one specific showtime.
   - Inputs: `slug` (required), `session_id` (required integer), `cinema_id` (required string, e.g. `"CCC"`, `"HCM"`), `min_adjacent_seats` (default `2`), `include_seat_map` (default `false`), `force_refresh`.
   - Returns: `availability_status` (`SOLD_OUT` | `LIMITED` | `AVAILABLE`), `is_sold_out`, `available_seats`, `occupied_seats`, `unavailable_seats`, `total_seats`, `occupancy_percent`, `max_consecutive_seats`, `adjacent_blocks[]`, `areas[]` (`adult_price_lkr`, `child_price_lkr`, `free_seats_by_row`), `booking_url`, and `selectionInstructions`.

4. **`check_movie_availability`** — Main availability check across active showtimes for a movie (ideal for *"Is everything booked?"* or *"Are there 4 seats together tonight at Havelock?"*).
   - Inputs: `slug_or_query` (required), `date`, `location`, `experience`, `min_seats` (default `1`), `min_adjacent_seats`, `only_available` (default `false`), `max_sessions_to_check` (default `15`, max `30`), `include_seat_map`, `force_refresh`.
   - Returns: `summary` (`headline`, `available_count`, `limited_count`, `sold_out_count`, `all_checked_sold_out`), per-session seat/price/adjacent details, `booking_url`, and `selectionInstructions`.

5. **`find_available_shows`** — Cross-movie availability search for open-ended queries (e.g., *"Is anything available in IMAX tonight?"* or *"Any 2 seats together at CCC tomorrow?"*).
   - Inputs: `date`, `location`, `experience`, `movie_query`, `min_seats` (default `1`), `min_adjacent_seats`, `max_movies` (default `6`, max `15`), `max_sessions_per_movie` (default `4`, max `10`), `force_refresh`.
   - Returns: `summary` (`headline`, `movies_evaluated`, `sessions_checked`, `matching_shows_count`, `sold_out_count`) and matching `shows[]` ranked by availability with `booking_url` and `selectionInstructions`.

## Recommended Agent Workflow

- **Specific movie + date/cinema/seat requirement:** Call `check_movie_availability` directly.
- **Open-ended query ("what's open in IMAX / Gold Class tonight?"):** Call `find_available_shows`.
- **Single known showtime deep-dive (row-by-row map):** Call `get_movie_showtimes` to obtain `session_id` and `cinema_id`, then `check_showtime_seats`.
- **Present results clearly:** List **SOLD OUT** vs **AVAILABLE / LIMITED** shows, remaining seat counts, adjacent seat rows/blocks (e.g., `4 together in Row G`), LKR ticket prices, and always include the clickable `booking_url` (`https://www.scopecinemas.com/movies/<slug>/showtimes`) plus `selectionInstructions`.

## Remote `/mcp` Endpoint Setup (Streamable HTTP)

Endpoint URL: `https://scope-cinemas-mcp.vercel.app/mcp`

Each MCP client uses a slightly different key for remote HTTP servers (`serverUrl` vs `mcp-remote` vs `url` vs `httpUrl`):

### Antigravity (`mcp_config.json`)

Antigravity requires `"serverUrl"` (not `"url"`):

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "serverUrl": "https://scope-cinemas-mcp.vercel.app/mcp"
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`) & Claude Web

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

For **Claude Web / Pro**, go to **Settings → Connectors → Add custom connector** and paste `https://scope-cinemas-mcp.vercel.app/mcp`.

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "url": "https://scope-cinemas-mcp.vercel.app/mcp"
    }
  }
}
```

### Claude Code (CLI)

```bash
claude mcp add --transport http scope-cinemas https://scope-cinemas-mcp.vercel.app/mcp
```

### VS Code (`.vscode/mcp.json`)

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

### Gemini CLI (`~/.gemini/settings.json`)

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "httpUrl": "https://scope-cinemas-mcp.vercel.app/mcp"
    }
  }
}
```

### ChatGPT

Enable **Developer Mode** in **Settings → Apps & Connectors → Create**, and enter `https://scope-cinemas-mcp.vercel.app/mcp` as the MCP Server URL.

## Local Stdio Setup

Repository: `https://github.com/cc1-a/scope-cinemas-mcp`

### Windows (PowerShell)

```powershell
# 1. Install Node.js 20+ LTS and Git (if not already installed)
winget install OpenJS.NodeJS.LTS Git.Git

# 2. Clone, install dependencies, and build
git clone https://github.com/cc1-a/scope-cinemas-mcp.git "$env:USERPROFILE\scope-cinemas-mcp"
cd "$env:USERPROFILE\scope-cinemas-mcp"
npm install
npm run build

# 3. Smoke test via CLI
node dist\index.js --cli list_movies '{"status":"now_showing"}'
```

Add to Claude Desktop (`%APPDATA%\Claude\claude_desktop_config.json`) or Antigravity `mcp_config.json`:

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

### macOS & Linux

```bash
git clone https://github.com/cc1-a/scope-cinemas-mcp.git ~/scope-cinemas-mcp
cd ~/scope-cinemas-mcp
npm install
npm run build
node dist/index.js --cli list_movies '{"status":"now_showing"}'
```

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `~/.config/Claude/claude_desktop_config.json` (Linux):

```json
{
  "mcpServers": {
    "scope-cinemas": {
      "command": "node",
      "args": [
        "/absolute/path/to/scope-cinemas-mcp/dist/index.js"
      ]
    }
  }
}
```
