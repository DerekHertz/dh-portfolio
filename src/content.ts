export const cats = [
  {
    name: "Momo",
    line: "I fixed it already.",
    role: "British shorthair · grumpy genius",
  },
  { name: "Gojo", line: "Again! Again!", role: "Ragdoll · tiny troublemaker" },
  { name: "Fuji", line: "Stay close, okay?", role: "Tabby · chatty cuddlebug" },
] as const;

export const projects = [
  {
    name: "Rewind Rumble",
    repo: "RewindRumble",
    page: "https://github.com/DerekHertz/RewindRumble#demo",
    linkLabel: "Demo gallery",
    stack: "Rust + React",
    pitch:
      "A living-room party game on your TV where every player’s phone is a buzzer.",
    detail:
      "Host from a laptop, scan a QR code over local Wi-Fi, and guess what happens next in shared video clips.",
    resumePitch:
      "Living-room TV party game controlled by phones over local Wi-Fi, gated by 64 automated crowd physics simulations.",
    spec: {
      headline: "64 crowd sims · <= 1.5s settle",
      outcome:
        "Groups turn shared video clips into a living-room TV game show controlled from their phones over local Wi-Fi.",
      metric:
        "Automated physics tests require all avatars to settle into place within 1.5 seconds across 64 crowd simulations.",
      built:
        "AI-assisted workflow gated by physics simulations, browser checks, and a strict repo merge gate.",
      caught:
        "Avatars got stranded on top of other players' heads—all 64 simulations failed before PR #176 and passed after.",
      next: "Restore jumping when wedged between heads (follow-up from PR #176) and fix a stale desktop integration assertion (issue #147).",
      proof: [
        {
          label: "Command",
          receipt:
            "pnpm merge-gate (scripts/merge-gate.mjs) runs the web Vitest suites and gate checks.",
        },
        {
          label: "Physics regression",
          receipt:
            "crowdPush.test.ts enforces <= 1.5s crowd settle across 64 simulation runs (PR #176).",
        },
        {
          label: "Known open edge case",
          receipt:
            "Stale desktop integration assertion tracked outside the merge gate (Issue #147).",
        },
      ],
    },
  },
  {
    name: "After Class",
    repo: "after-class",
    page: "https://useafterclass.com",
    linkLabel: "Invite-only beta",
    stack: "Bun + SQLite",
    pitch: "An active-recall study companion for YouTube lectures.",
    detail:
      "Explain a concept in your own words, then jump straight to the exact video frame or caption to verify your answer.",
    resumePitch:
      "Active-recall study companion for YouTube lectures, backed by a 76-state TLA+ verified save-and-retry flow.",
    spec: {
      headline: "76 TLA+ states · mutant-checked",
      outcome:
        "A study companion for YouTube lectures—learners explain concepts in their own words and jump straight back to the supporting frame or caption.",
      metric:
        "The finish-and-save flow is formally modeled in TLA+ across 76 states and verified alongside deliberately broken model mutants.",
      built:
        "AI-assisted workflow backed by Bun test suites and TLA+ formal verification.",
      caught:
        "Failed saves stayed stuck after a retry; regression #95 proves retrying across a restart saves cleanly once.",
      next: "Prevent delayed network responses from hiding a newly requested review (issue #354).",
      proof: [
        {
          label: "Formal model",
          receipt:
            "docs/flows/model/check-review-end.sh explores 76 finish-and-save states and asserts broken mutant variants fail (verify-review-end/SKILL.md).",
        },
        {
          label: "Playback boundary test",
          receipt:
            "bun test (test/capture.test.ts) proves skipped lecture footage stays outside watched intervals.",
        },
        {
          label: "Known open edge case",
          receipt: "Delayed-response race tracked in Issue #354.",
        },
      ],
    },
  },
  {
    name: "Under Wraps",
    repo: "UnderWraps",
    page: "https://underwraps-family.vercel.app/demo",
    linkLabel: "Interactive demo",
    stack: "Next.js + Postgres",
    pitch: "Shared gift wishlists that keep the surprise intact.",
    detail:
      "Claim a gift on a group wishlist—everyone except the recipient sees it’s taken, so nobody buys a duplicate.",
    resumePitch:
      "Shared group gift wishlists enforced by Postgres concurrency tests and automated privacy mutation checks.",
    spec: {
      headline: "10-way claim race · 4 privacy mutants",
      outcome:
        "Shared group gift wishlists that keep surprises intact—everyone except the recipient sees claimed gifts so nobody buys a duplicate.",
      metric:
        "Real Postgres concurrency tests pit 10 simultaneous claimers against one gift to enforce a single winner; 4 privacy mutants verify no redaction leak slips through.",
      built:
        "AI-assisted workflow guarded by Postgres race tests, redaction mutation testing, and end-to-end browser privacy checks.",
      caught:
        "Wishes appeared in random order when timestamps tied (reproduced and fixed in PR #36).",
      next: "Catch contradictory agent instructions automatically in CI (open PR #121).",
      proof: [
        {
          label: "Concurrency invariant",
          receipt:
            "claims.postgres.test.ts runs 10 simultaneous claimers against Postgres and asserts a single winner.",
        },
        {
          label: "Privacy mutation testing",
          receipt:
            "pnpm test:redaction-mutants deliberately breaks 4 recipient-privacy protections and requires tests to catch every regression.",
        },
        {
          label: "Browser privacy gate",
          receipt:
            "pnpm verify verifies recipient redaction end-to-end in a real browser.",
        },
      ],
    },
  },
] as const;
const productNotes = {
  RewindRumble: {
    capture: {
      src: "/art/cards/rewind-rumble.webp",
      alt: "Hot Seat results and the players on the TV stage",
    },
    tags: ["RUST PHYSICS", "LOCAL WI-FI"] as const,
    summary:
      "Turn shared video clips into a live TV game show controlled from players' phones.",
    problem:
      "When a crowd of players jumps at once, avatars overlap or get stuck—breaking readability on a shared screen.",
    approach:
      "Built a Rust-backed crowd physics simulation and gated every merge behind automated settling-time tests.",
    tradeoff:
      "Local Wi-Fi keeps large video files private and latency low, but requires all players on the same network.",
  },
  "after-class": {
    capture: {
      src: "/art/cards/after-class.webp",
      alt: "After Class study room with a lecture recall prompt",
    },
    tags: ["TLA+ VERIFIED", "FRAME RECALL"] as const,
    summary:
      "Explain a lecture in your own words and check it against the exact source frame.",
    problem:
      "Double-checking a concept usually means scrubbing blindly through an hour-long video.",
    approach:
      "Link each explanation to a timestamped frame or caption, backed by a formally verified save-and-retry flow.",
    tradeoff:
      "Tracking exact watched intervals prevents false progress when users skip ahead, at the cost of tighter playback state management.",
  },
  UnderWraps: {
    capture: {
      src: "/art/cards/under-wraps.webp",
      alt: "Two wrapped gifts on a demo member’s wishlist",
    },
    tags: ["CLAIM RACE", "PRIVACY MUTANTS"] as const,
    summary:
      "Coordinate group gifts without spoiling the surprise for the recipient.",
    problem:
      "Two people can claim the same gift at once, or a leaky query can accidentally reveal who bought what.",
    approach:
      "Enforce single-winner claims in Postgres and run automated privacy mutation tests across every user view.",
    tradeoff:
      "Role-aware redaction guarantees zero spoilers, but every query and UI view must be verified per viewer.",
  },
};

const gios = {
  kind: "coursework",
  course: "CS 6200",
  courseGroup: "GIOS",
  stack: "CS 6200 · GIOS",
  page: "https://omscs.gatech.edu/cs-6200-introduction-operating-systems",
  linkLabel: "Course overview",
} as const;
const aos = {
  kind: "coursework",
  course: "CS 6210",
  courseGroup: "AOS",
  stack: "CS 6210 · AOS",
  page: "https://omscs.gatech.edu/cs-6210-advanced-operating-systems",
  linkLabel: "Course overview",
} as const;

export const projectDeck = [
  ...projects.map((product) => ({
    ...product,
    ...productNotes[product.repo],
    kind: "product" as const,
    id: product.repo,
  })),
  {
    ...gios,
    id: "gios-file-transfer",
    tags: ["TCP SOCKETS", "THREAD POOL"] as const,
    name: "Multithreaded file transfer",
    problemTask:
      "Build a custom HTTP-like file transfer protocol over raw TCP sockets with strict header validation and timeouts, then scale both the server and client to handle concurrent workloads with boss-worker POSIX thread pools.",
    tradeoff:
      "Passing request context ownership and duplicated paths from the boss thread to workers adds explicit cleanup responsibility, but prevents use-after-free bugs and lets workers stream files concurrently with thread-safe pread().",
    learned:
      "Clean concurrency is mostly about boundaries and teardown—early client tests hung on shutdown until I paired a global completion flag with pthread_cond_broadcast() to wake every sleeping worker, and Valgrind with AddressSanitizer caught ownership bugs before they became silent leaks.",
  },
  {
    ...gios,
    id: "gios-proxy-cache",
    tags: ["POSIX QUEUE", "SHARED MEMORY"] as const,
    name: "Proxy cache",
    problemTask:
      "Build a proxy server that translates file requests into HTTP via libcurl, then connect it to a separate multithreaded cache daemon using POSIX message queues for commands and shared memory for chunked file transfers.",
    tradeoff:
      "Splitting control (message queues) from data (shared-memory slots) avoids copying large files through the kernel, but couples both processes tightly—requiring tests with fewer, equal, and more segments than worker threads to prove workers block cleanly instead of deadlocking.",
    learned:
      "IPC error paths cannot just exit()—an early failure path terminated the cache without returning its shared-memory slot to the free queue, hanging the proxy until timeout. Returning cleanly and releasing slots fixed the hang even under artificial 100ms cache delays.",
  },
  {
    ...gios,
    id: "gios-grpc-dfs",
    tags: ["CHUNK STREAM", "INOTIFY"] as const,
    name: "gRPC distributed file system",
    problemTask:
      "Design and implement a concurrent client-server file system in C++ over gRPC with chunked streaming, write locks, local inotify directory watching, and asynchronous server-to-client consistency callbacks.",
    tradeoff:
      "Batching updates into a single repeated FileMetaData callback avoids blocking clients on per-file streams, and staging writes to .tmp files before renaming prevents inotify feedback loops—at the cost of filtering .tmp paths during directory scans.",
    learned:
      "File sync lives in the edge cases: inotify fires IN_CREATE before a new file has any bytes (requiring a 0-byte cancel and lock release), and reconciling concurrent clients required combining checksums with utime()-synced mtimes rather than trusting timestamps alone.",
  },
  {
    ...aos,
    id: "aos-vcpu-memory",
    tags: ["5% SPREAD", "RAM STEPS"] as const,
    name: "vCPU scheduler and memory coordinator",
    pitch: "Rebalancing CPU and memory across running VMs.",
    systemsIdea:
      "The scheduler repins vCPUs only when the load spread passes 5%, and memory moves in steps.",
    whatIBuilt: "Both policies.",
    tradeoff:
      "Reacting fast balances load better, but if it reacts too often, the VMs thrash.",
  },
  {
    ...aos,
    id: "aos-barriers",
    tags: ["MCS TREE", "TOURNAMENT"] as const,
    name: "Barrier synchronization",
    pitch: "Making many threads and processes wait for each other efficiently.",
    systemsIdea: "MCS tree and tournament barriers in OpenMP and MPI.",
    whatIBuilt: "The barrier implementations.",
    tradeoff:
      "Tree-shaped barriers cut contention, but they add rounds of messages.",
  },
  {
    ...aos,
    id: "aos-async-grpc",
    tags: ["ROUND ROBIN", "DEADLINES"] as const,
    name: "Async gRPC store",
    pitch: "A store that fans requests out to backends without blocking.",
    systemsIdea:
      "An async gRPC server with a thread pool, round-robin dispatch and deadlines.",
    whatIBuilt: "The thread pool and the async request handling.",
    tradeoff:
      "Deadlines keep one slow backend from hanging everyone, but slow requests just fail.",
  },
  {
    ...aos,
    id: "aos-mapreduce",
    tags: ["TASK STATE", "RPC RETRIES"] as const,
    name: "MapReduce",
    pitch:
      "A distributed MapReduce framework, built from the most barebones skeleton.",
    systemsIdea:
      "A master tracks every task and resends failed RPCs to workers.",
    whatIBuilt: "The master and the workers.",
    tradeoff:
      "Keeping every task addressable makes retries simple, but the master holds all the state.",
  },
] as const;
export type ProjectCard = (typeof projectDeck)[number];

export const github = "https://github.com/DerekHertz";
export const linkedin = "https://www.linkedin.com/in/derekhertzell/";
