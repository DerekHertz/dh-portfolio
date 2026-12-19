export const cats = [
  {
    name: "Momo",
    line: "I fixed it already.",
    role: "British shorthair · grumpy genius",
  },
  { name: "Gojo", line: "Again! Again!", role: "Ragdoll · tiny troublemaker" },
  { name: "Fuji", line: "Stay close, okay?", role: "Tabby · chatty cuddlebug" },
] as const;

export const email = "hello@derekhertzell.dev";
export const github = "https://github.com/DerekHertz";
export const linkedin = "https://www.linkedin.com/in/derekhertzell/";

export const projects = [
  {
    name: "Rewind Rumble",
    repo: "RewindRumble",
    page: "https://github.com/DerekHertz/RewindRumble#demo",
    linkLabel: "Demo gallery",
    stack: "Rust + React",
    fullTitle: "Rewind Rumble",
    artLines: ["Rewind", "Rumble"],
    slotNo: "001",
    rank: "SS-64",
    rankColors: ["#c81e53", "#680c2f"],
    foil: [1, 0.36, 0.61],
    winCenterY: 0.435,
    effectCopy: "Players use their phones as buzzers over local Wi-Fi. In 64 simulations, every crowd settled within 1.5 seconds.",
    capture: {
      src: "/art/cards/rewind-rumble.webp",
      alt: "Hot Seat results and the players on the TV stage",
    },
    tags: ["RUST PHYSICS", "LOCAL WI-FI"],
    resumePitch:
      "Living-room TV party game controlled by phones over local Wi-Fi, gated by 64 automated crowd physics simulations.",
    pitch:
      "A family wrapped TV party game where players use phones as buzzers over local Wi-Fi.",
    hook: "Local Wi-Fi play · <=1.5s crowd settle",
    spec: {
      headline: "64 simulated avatar cases",
      overview:
        'An end-of-year "family wrapped" TV party game hosted from a laptop. Players scan a QR code and use their phones as buzzers to guess what happens next in shared video clips.',
      approach:
        "I chose local Wi-Fi hosting so family videos stay off cloud servers, and required automated crowd-physics checks in the merge gate so avatars settle reliably.",
      tradeoffs:
        "Local hosting keeps personal clips private on the home network, though everyone has to be on the same Wi-Fi to join.",
      verified:
        "Automated physics tests check 64 simulated avatar cases and verify every case settles within 1.5 seconds (PR #176).",
      proof: [
        {
          label: "Physics regression",
          receipt:
            "crowdPush.test.ts checks the 1.5-second settling limit across 64 simulated cases.",
          href: "https://github.com/DerekHertz/RewindRumble/pull/176",
          linkText: "PR #176",
        },
        {
          label: "Merge check",
          receipt:
            "pnpm merge-gate runs the web Vitest suites, including the crowd tests.",
        },
        {
          label: "Remaining edge case",
          receipt:
            "An avatar wedged between two heads can still lose the ability to jump.",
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
    fullTitle: "After Class",
    artLines: ["After", "Class"],
    slotNo: "002",
    rank: "SS-76",
    rankColors: ["#1b52cf", "#0d2678"],
    foil: [0.47, 0.85, 1],
    winCenterY: 0.465,
    effectCopy: "Explain a lecture in your own words, then jump back to the frame that supports your answer.",
    capture: {
      src: "/art/cards/after-class.webp",
      alt: "After Class study room with a lecture recall prompt",
    },
    tags: ["TLA+ VERIFIED", "FRAME RECALL"],
    resumePitch:
      "Active-recall study companion for YouTube lectures, backed by a 76-state TLA+ verified save-and-retry flow.",
    pitch:
      "An active-recall study companion for YouTube lectures tied back to exact video frames.",
    hook: "Invite-only beta · 76 TLA+ save states",
    walkthrough: {
      label: "Public walkthrough",
      href: "https://github.com/DerekHertz/after-class#how-it-works",
    },
    spec: {
      headline: "76 finish-and-save states",
      overview:
        "An active-recall study companion for YouTube lectures in invite-only beta, with a public walkthrough. Learners explain concepts in their own words, then jump straight back to the supporting frame or caption.",
      approach:
        "I designed the study flow to check explanations against source frames, keep skipped footage out of watched progress, and formally model session saves.",
      tradeoffs:
        "Counting only watched intervals makes progress honest, though scrubbing through a lecture adds extra playback state to keep aligned.",
      verified:
        "A TLA+ model checks 76 finish-and-save states against broken variants, alongside a restart retry test (Issue #95) and skipped-footage playback checks.",
      proof: [
        {
          label: "Save regression",
          receipt:
            "The retry test covers a failed save followed by a restart and a single successful save.",
          href: "https://github.com/DerekHertz/after-class/issues/95",
          linkText: "Issue #95",
        },
        {
          label: "Formal model",
          receipt:
            "check-review-end.sh explores 76 finish-and-save states and checks that broken model variants fail.",
        },
        {
          label: "Playback boundary",
          receipt:
            "bun test test/capture.test.ts checks that skipped footage stays outside watched intervals.",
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
    fullTitle: "Under Wraps",
    artLines: ["Under", "Wraps"],
    slotNo: "003",
    rank: "S-10",
    rankColors: ["#b87a10", "#633806"],
    foil: [1, 0.84, 0.4],
    winCenterY: 0.455,
    effectCopy: "Ten people can race to claim the same gift. Only one gets it, and the recipient never sees who claimed it.",
    capture: {
      src: "/art/cards/under-wraps.webp",
      alt: "Two wrapped gifts on a demo member’s wishlist",
    },
    tags: ["CLAIM RACE", "PRIVACY MUTANTS"],
    resumePitch:
      "Shared group gift wishlists enforced by Postgres concurrency tests and automated privacy mutation checks.",
    pitch:
      "Shared group gift wishlists where shoppers coordinate claims without spoiling the surprise.",
    hook: "Interactive demo · 10-way claim tests",
    spec: {
      headline: "10-way claim race · 4 privacy variants",
      overview:
        "A shared group gift wishlist app that keeps surprises secret. Shoppers claim gifts to avoid duplicates while the recipient view stays blind, with a giver/recipient switcher in the interactive demo.",
      approach:
        "I designed the app around two core risks: simultaneous shoppers claiming the same gift, and claim details leaking across viewer roles.",
      tradeoffs:
        "Hiding claims from recipients keeps surprises intact, though every screen and query showing a wishlist must filter by viewer role.",
      verified:
        "Automated checks run 10 simultaneous claims on one gift, catch 4 broken privacy variants (redaction mutants), test recipient browser views, and cover tied wishlist ordering (PR #36).",
      proof: [
        {
          label: "Claim race",
          receipt:
            "claims.postgres.test.ts sends ten claims for one gift to Postgres and checks for one winner.",
        },
        {
          label: "Recipient privacy",
          receipt:
            "pnpm test:redaction-mutants breaks four privacy protections. Browser tests also check what recipients see.",
        },
        {
          label: "Wishlist order",
          receipt:
            "I reproduced and fixed unstable ordering when two wishes shared a timestamp.",
          href: "https://github.com/DerekHertz/UnderWraps/pull/36",
          linkText: "PR #36",
        },
      ],
    },
  },
] as const;

const coursework = {
  kind: "coursework",
  linkLabel: "Course overview",
  evidenceNote:
    "Coursework repository kept private per Georgia Tech OMSCS Honor Code.",
} as const;

const gios = {
  ...coursework,
  course: "CS 6200",
  courseGroup: "GIOS",
  stack: "CS 6200 · GIOS",
  page: "https://omscs.gatech.edu/cs-6200-introduction-operating-systems",
} as const;
const aos = {
  ...coursework,
  course: "CS 6210",
  courseGroup: "AOS",
  stack: "CS 6210 · AOS",
  page: "https://omscs.gatech.edu/cs-6210-advanced-operating-systems",
} as const;

export const projectDeck = [
  ...projects.map((product) => ({
    ...product,
    kind: "product" as const,
    id: product.repo,
  })),
  {
    ...gios,
    id: "gios-file-transfer",
    tags: ["TCP SOCKETS", "THREAD POOL"],
    name: "TCP File Transfer",
    fullTitle: "Multithreaded TCP File Transfer",
    artLines: ["TCP File", "Transfer"],
    slotNo: "004",
    rank: "A-04",
    rankColors: ["#bf4932", "#672036"],
    foil: [1, 0.59, 0.35],
    winCenterY: 0.46,
    effectCopy: "A pool of workers streams files to several clients at once. Each worker cleans up its own connection.",
    pitch:
      "A multithreaded C file transfer server and client built over raw POSIX TCP sockets.",
    hook: "C POSIX sockets · Valgrind & ASan checked",
    spec: {
      overview:
        "A multithreaded TCP file transfer server and client written in C. Clients send concurrent file requests over POSIX sockets while the server validates headers and streams files in parallel.",
      approach:
        "I designed boss-worker POSIX thread pools where each worker owns and frees its request context, paired with a completion flag and broadcast wakeup so idle workers exit cleanly on shutdown.",
      tradeoffs:
        "Per-worker ownership enables parallel file streaming without heavy locking, though every exit and error path must release its own memory.",
      verified:
        "I tested concurrent transfers and shutdown behavior under Valgrind and AddressSanitizer to confirm clean memory ownership and leak-free teardown.",
    },
  },
  {
    ...gios,
    id: "gios-proxy-cache",
    tags: ["POSIX QUEUE", "SHARED MEMORY"],
    name: "Proxy Cache",
    fullTitle: "Proxy Cache",
    artLines: ["Proxy", "Cache"],
    slotNo: "005",
    rank: "A-05",
    rankColors: ["#08756c", "#113e5c"],
    foil: [0.38, 1, 0.79],
    winCenterY: 0.46,
    effectCopy: "The proxy sends commands through a queue and reads file chunks directly from shared memory.",
    pitch:
      "An HTTP proxy linked to a cache daemon via POSIX message queues and shared memory.",
    hook: "Message-queue control · shared-memory data",
    spec: {
      overview:
        "A multithreaded HTTP proxy server paired with a separate cache daemon in C. The proxy handles file requests and reads cached responses directly from inter-process shared memory.",
      approach:
        "I separated control from data using POSIX message queues for commands and shared-memory slots for file chunks, ensuring error paths return cleanly and free their slots.",
      tradeoffs:
        "Shared memory avoids copying large payloads through the kernel, though both processes depend on strict slot handoff to prevent stalls.",
      verified:
        "I tested with fewer, equal, and more slots than workers, including cache errors and a 100 ms cache delay, to confirm clean blocking and recovery.",
    },
  },
  {
    ...gios,
    id: "gios-grpc-dfs",
    tags: ["CHUNK STREAM", "INOTIFY"],
    name: "gRPC File Sync",
    fullTitle: "gRPC Distributed File System",
    artLines: ["gRPC", "File Sync"],
    slotNo: "006",
    rank: "S-06",
    rankColors: ["#3363a4", "#253469"],
    foil: [0.33, 0.81, 1],
    winCenterY: 0.46,
    effectCopy: "Clients sync files in chunks. Each download stays in a temporary file until the whole file arrives.",
    pitch:
      "A concurrent C++ distributed file system that keeps client directories synced over gRPC.",
    hook: "C++ gRPC sync · locks, inotify & staging",
    spec: {
      overview:
        "A concurrent C++ distributed file system over gRPC that keeps multiple client directories synchronized with a central server using chunked file streaming and asynchronous update callbacks.",
      approach:
        "I combined server-side write locks, local inotify directory watching, and .tmp write staging before atomic rename, while cancelling empty zero-byte uploads so partial files never lock out peers.",
      tradeoffs:
        "Staging incoming files as .tmp prevents sync feedback loops and half-written reads, though every directory scan has to filter temporary files out.",
      verified:
        "I reconciled concurrent client edits using file checksums and synchronized modification times, and checked that staged local writes do not trigger repeat uploads.",
    },
  },
  {
    ...aos,
    id: "aos-vcpu-memory",
    tags: ["5% SPREAD", "RAM STEPS"],
    name: "VM Resource Manager",
    fullTitle: "vCPU Scheduler and Memory Coordinator",
    artLines: ["VM Resource", "Manager"],
    slotNo: "007",
    rank: "S-07",
    rankColors: ["#633ea5", "#312567"],
    foil: [0.8, 0.58, 1],
    winCenterY: 0.46,
    effectCopy: "Move a virtual CPU only when the move narrows a load gap over 5%. Adjust memory in 85 MB steps.",
    pitch:
      "A libvirt hypervisor manager that balances vCPUs and RAM across live KVM virtual machines.",
    hook: "libvirt KVM · 5% CPU spread & 85 MB RAM",
    spec: {
      overview:
        "A hypervisor resource manager built with libvirt that dynamically balances virtual CPUs and memory allocations across running KVM virtual machines.",
      approach:
        "I tracked VMs by UUID, repinning a vCPU from the busiest to least busy host core only when per-core load spread passes 5% and the move narrows the gap. Memory balloons adjust in 85 MB hysteresis steps while preserving host and guest headroom.",
      tradeoffs:
        "Hysteresis thresholds and 85 MB steps stop VMs from thrashing or starving, though they deliberately leave small imbalances untouched.",
      verified:
        "I tested both policies across three multi-VM CPU workloads and single-VM, all-VM, and A/B memory contention runs.",
    },
  },
  {
    ...aos,
    id: "aos-barriers",
    tags: ["MCS TREE", "TOURNAMENT"],
    name: "Barrier Sync",
    fullTitle: "Barrier Synchronization",
    artLines: ["Barrier", "Sync"],
    slotNo: "008",
    rank: "A-08",
    rankColors: ["#982967", "#4c184c"],
    foil: [1, 0.52, 0.85],
    winCenterY: 0.46,
    effectCopy: "Threads and processes wait for each other at a barrier before moving on to the next round.",
    pitch:
      "Shared-memory and distributed barrier synchronization library benchmarked on PACE-ICE.",
    hook: "OpenMP & MPI · 100k × 20 PACE-ICE trials",
    spec: {
      overview:
        "A parallel barrier synchronization library coordinating OpenMP threads and MPI processes across shared-memory and distributed cluster nodes.",
      approach:
        "I built OpenMP centralized sense-reversal and 4-ary/binary MCS tree barriers, MPI dissemination (ceil(log2 P) rounds) and tournament barriers, and a combined MCS + dissemination barrier, fixing a 4+-thread local_sense deadlock.",
      tradeoffs:
        "Up to 12 threads, extra atomic flag writes let sense-reversal beat MCS despite lower contention; tournament also trails dissemination's single-phase rounds.",
      verified:
        "Measured on PACE-ICE over 100,000-iteration loops × 20 trials (omp_get_wtime(), MPI_Wtime()): dissemination beat tournament with ceil(log2 P) spikes at 3, 5, 7 processes, and combined beat standalone MPI above 2 threads/node.",
    },
  },
  {
    ...aos,
    id: "aos-async-grpc",
    tags: ["ROUND ROBIN", "DEADLINES"],
    name: "Async gRPC Store",
    fullTitle: "Async gRPC Store",
    artLines: ["Async", "gRPC Store"],
    slotNo: "009",
    rank: "S-09",
    rankColors: ["#1b5891", "#1e285e"],
    foil: [0.45, 0.85, 1],
    winCenterY: 0.46,
    effectCopy: "The store asks vendors for bids in parallel. After one second it skips late replies so shoppers can move on.",
    pitch:
      "An async multithreaded C++ gRPC storefront that fans price queries out to backend vendors.",
    hook: "Async C++ gRPC · 1000 ms vendor deadlines",
    spec: {
      overview:
        "An asynchronous multithreaded C++ gRPC storefront that accepts concurrent shopper product queries and gathers price bids from multiple backend vendors without blocking.",
      approach:
        "I paired a nonblocking gRPC server with a worker thread pool, round-robin vendor stub dispatch, and per-request fan-out using 1000 ms per-vendor deadlines so one slow backend cannot stall callers.",
      tradeoffs:
        "Enforcing a 1000 ms vendor cutoff keeps storefront responses timely under backend slowdowns, though a shopper may miss a cheaper bid that arrives late.",
      verified:
        "I traced completion-queue draining and expiration handling across concurrent requests to confirm late or failed vendor replies are omitted cleanly without hanging the caller.",
    },
  },
  {
    ...aos,
    id: "aos-mapreduce",
    tags: ["TASK STATE", "RPC RETRIES"],
    name: "MapReduce",
    fullTitle: "MapReduce",
    artLines: ["MapReduce"],
    slotNo: "010",
    rank: "SS-10",
    rankColors: ["#8a4599", "#34265b"],
    foil: [0.85, 0.64, 1],
    winCenterY: 0.46,
    effectCopy: "Workers split the input at line breaks, then group matching keys. The scheduler resets failed tasks for retry.",
    pitch:
      "A distributed C++ MapReduce framework built from a barebones skeleton over async gRPC.",
    hook: "Async gRPC master-worker · custom sharding",
    spec: {
      overview:
        "A distributed C++ MapReduce framework built from a barebones skeleton that splits input files into shards, runs parallel map jobs across workers, and regroups sorted key-value outputs in a reduce phase.",
      approach:
        "I designed the gRPC protocol, newline-aligned file sharding, hash-partitioned map/reduce workers, and a central master tracking READY, ASSIGNED, and DONE task states.",
      tradeoffs:
        "Centralized task vectors simplify tracking and retries, though the single master owns all scheduling state.",
      verified:
        "I traced non-OK RPC handling using task and worker IDs stored in call context so failed tasks reset cleanly; killed-worker recovery was designed in code rather than proved by a separate fault-injection test.",
    },
  },
] as const;
export type ProjectCard = (typeof projectDeck)[number];
