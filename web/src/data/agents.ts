export interface AgentCharacter {
  id: number;
  name: string;
  role: string;
  avatar: string;
  /** Deterministic scattered offsets from viewport center (% of viewport width/height) */
  scatterX: number;
  scatterY: number;
  /** Depth scale in Section 2 (smaller = farther away) */
  scatterScale: number;
  /** Opacity in Section 2 */
  scatterOpacity: number;
  /** Z-index layer in Section 2 (all behind Manifesto text at z-10) */
  scatterZ: number;
}

export const AGENTS: AgentCharacter[] = [
  {
    id: 1,
    name: 'Nora',
    role: 'Account Executive',
    avatar: '/avatars/agent-01.png',
    scatterX: -39,
    scatterY: -34,
    scatterScale: 1.04,
    scatterOpacity: 0.88,
    scatterZ: 2,
  },
  {
    id: 2,
    name: 'Julian',
    role: 'Finance Partner',
    avatar: '/avatars/agent-02.png',
    scatterX: -18,
    scatterY: -39,
    scatterScale: 0.72,
    scatterOpacity: 0.42,
    scatterZ: 1,
  },
  {
    id: 3,
    name: 'Milo',
    role: 'QA Engineer',
    avatar: '/avatars/agent-03.png',
    scatterX: 8,
    scatterY: -41,
    scatterScale: 0.92,
    scatterOpacity: 0.76,
    scatterZ: 2,
  },
  {
    id: 4,
    name: 'Theo',
    role: 'Cinema Scout',
    avatar: '/avatars/agent-04.png',
    scatterX: 34,
    scatterY: -35,
    scatterScale: 1.08,
    scatterOpacity: 0.9,
    scatterZ: 2,
  },
  {
    id: 5,
    name: 'Emma',
    role: 'Support Lead',
    avatar: '/avatars/agent-05.png',
    scatterX: 43,
    scatterY: -14,
    scatterScale: 0.84,
    scatterOpacity: 0.68,
    scatterZ: 2,
  },
  {
    id: 6,
    name: 'Soren',
    role: 'Data Steward',
    avatar: '/avatars/agent-06.png',
    scatterX: 41,
    scatterY: 16,
    scatterScale: 0.98,
    scatterOpacity: 0.82,
    scatterZ: 2,
  },
  {
    id: 7,
    name: 'Kira',
    role: 'Release Manager',
    avatar: '/avatars/agent-07.png',
    scatterX: 36,
    scatterY: 36,
    scatterScale: 0.76,
    scatterOpacity: 0.5,
    scatterZ: 1,
  },
  {
    id: 8,
    name: 'Zaria',
    role: 'Ops Analyst',
    avatar: '/avatars/agent-08.png',
    scatterX: 16,
    scatterY: 38,
    scatterScale: 1.02,
    scatterOpacity: 0.85,
    scatterZ: 2,
  },
  {
    id: 9,
    name: 'Paloma',
    role: 'Research Lead',
    avatar: '/avatars/agent-09.png',
    scatterX: -11,
    scatterY: 40,
    scatterScale: 0.68,
    scatterOpacity: 0.36,
    scatterZ: 1,
  },
  {
    id: 10,
    name: 'Devon',
    role: 'Security Auditor',
    avatar: '/avatars/agent-10.png',
    scatterX: -36,
    scatterY: 35,
    scatterScale: 0.95,
    scatterOpacity: 0.8,
    scatterZ: 2,
  },
  {
    id: 11,
    name: 'Linnea',
    role: 'Design Ops',
    avatar: '/avatars/agent-11.png',
    scatterX: -43,
    scatterY: 13,
    scatterScale: 0.74,
    scatterOpacity: 0.48,
    scatterZ: 1,
  },
  {
    id: 12,
    name: 'Mateo',
    role: 'Growth Strategist',
    avatar: '/avatars/agent-12.png',
    scatterX: -42,
    scatterY: -12,
    scatterScale: 0.9,
    scatterOpacity: 0.74,
    scatterZ: 2,
  },
  {
    id: 13,
    name: 'Asha',
    role: 'Onboarding Coach',
    avatar: '/avatars/agent-13.png',
    scatterX: -27,
    scatterY: -25,
    scatterScale: 0.6,
    scatterOpacity: 0.28,
    scatterZ: 1,
  },
  {
    id: 14,
    name: 'Bram',
    role: 'Incident Commander',
    avatar: '/avatars/agent-14.png',
    scatterX: 26,
    scatterY: -24,
    scatterScale: 0.62,
    scatterOpacity: 0.3,
    scatterZ: 1,
  },
  {
    id: 15,
    name: 'Cleo',
    role: 'Legal Reviewer',
    avatar: '/avatars/agent-15.png',
    scatterX: 25,
    scatterY: 27,
    scatterScale: 0.58,
    scatterOpacity: 0.26,
    scatterZ: 1,
  },
  {
    id: 16,
    name: 'Ravi',
    role: 'Platform Concierge',
    avatar: '/avatars/agent-16.png',
    scatterX: -24,
    scatterY: 26,
    scatterScale: 0.64,
    scatterOpacity: 0.32,
    scatterZ: 1,
  },
];

export interface McpToolSummary {
  name: string;
  description: string;
}

export const SCOPE_MCP_TOOLS: McpToolSummary[] = [
  {
    name: 'list_movies',
    description:
      'Search Now Showing, Exclusive, and Coming Soon movies at Scope Cinemas with formats, languages, locations, and direct showtimes links.',
  },
  {
    name: 'get_movie_showtimes',
    description:
      'Retrieve showtimes for any title grouped by date, theater, and experience (IMAX, Atmos, Luxe) with session and cinema IDs.',
  },
  {
    name: 'check_showtime_seats',
    description:
      'Inspect live seat availability, sold-out status, LKR pricing by area, and consecutive adjacent seat blocks for a specific showtime.',
  },
  {
    name: 'check_movie_availability',
    description:
      'Summarize AVAILABLE, LIMITED, and SOLD OUT status across active sessions for a movie matching date, venue, or seat count criteria.',
  },
  {
    name: 'find_available_shows',
    description:
      'Scan across multiple Scope Cinemas movies to locate open shows matching your date, location, experience, and adjacent seat needs.',
  },
];
