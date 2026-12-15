type Month =
  `${number}-${"01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11" | "12"}`;

type Education = {
  id: string;
  institution: string;
  degree: "M.S." | "B.S.";
  field: string;
  concentration?: string;
  start: Month;
  topics: readonly string[];
} & (
  | { status: "in-progress"; expectedEnd: Month; end?: never }
  | { status: "completed"; end: Month; expectedEnd?: never }
);

export type Resume = {
  schemaVersion: 1;
  person: {
    displayName: string;
    location: string;
    summary: string;
    profileIds: readonly ["github", "linkedin"];
  };
  experience: readonly {
    id: string;
    employer: string;
    role: string;
    city: string;
    start: Month;
    end: Month;
    bullets: readonly [string, ...string[]];
  }[];
  education: readonly Education[];
  projectIds: readonly ["rewind-rumble", "after-class", "under-wraps"];
  skillGroups: readonly {
    label:
      | "Languages"
      | "Frontend"
      | "Backend & Data"
      | "Infrastructure"
      | "AI Engineering";
    items: readonly string[];
  }[];
  pdf: {
    href: "/resume/derek-hertzell.pdf";
    pageCount: 1;
    byteLength: number;
    sha256: string;
  };
};

export const pdfHref = "/resume/derek-hertzell.pdf";

// Only these reviewed claims may cross from the local CV into a public artifact.
export const reviewed = {
  schemaVersion: 1,
  person: {
    displayName: "Derek Hertzell",
    location: "Berkeley, CA",
    summary:
      "I build software for people who need to check the work their tools do for them.",
    profileIds: ["github", "linkedin"],
  },
  experience: [
    {
      id: "terray-process",
      employer: "Terray Therapeutics",
      role: "Process Engineer (Software Automation)",
      city: "Monrovia, CA",
      start: "2024-05",
      end: "2026-04",
      bullets: [
        "Built Python computer vision pipelines (OpenCV, EasyOCR) and automated verification checks to catch barcode and microarray errors before high-throughput runs.",
      ],
    },
    {
      id: "terray-research",
      employer: "Terray Therapeutics",
      role: "Research Associate",
      city: "Monrovia, CA",
      start: "2022-09",
      end: "2024-05",
      bullets: [
        "Shipped an internal production web app replacing paper post-experiment forms with a searchable digital record, alongside high-throughput screening.",
      ],
    },
  ],
  education: [
    {
      id: "georgia-tech",
      institution: "Georgia Institute of Technology",
      degree: "M.S.",
      field: "Computer Science",
      concentration: "Computing Systems",
      start: "2026-01",
      status: "in-progress",
      expectedEnd: "2028-05",
      topics: ["Computing Systems", "OS, Distributed Systems & Networks"],
    },
    {
      id: "wgu",
      institution: "Western Governors University",
      degree: "B.S.",
      field: "Computer Science",
      start: "2025-01",
      status: "completed",
      end: "2025-12",
      topics: [],
    },
    {
      id: "asu",
      institution: "Arizona State University",
      degree: "B.S.",
      field: "Biological Sciences",
      concentration: "Genetics, Cell & Developmental Biology",
      start: "2019-08",
      status: "completed",
      end: "2022-05",
      topics: [],
    },
  ],
  projectIds: ["rewind-rumble", "after-class", "under-wraps"],
  skillGroups: [
    {
      label: "Languages",
      items: ["TypeScript/JavaScript", "Python", "SQL", "C", "C++", "Bash"],
    },
    { label: "Frontend", items: ["React", "Next.js"] },
    {
      label: "Backend & Data",
      items: [
        "PostgreSQL",
        "SQLite",
        "FastAPI",
        "Streamlit",
        "Snowflake",
        "OpenCV",
        "pandas",
        "NumPy",
        "pytest",
      ],
    },
    {
      label: "Infrastructure",
      items: [
        "Docker",
        "AWS (EC2)",
        "Terraform",
        "Git",
        "GitHub Actions",
        "Linux",
        "gRPC",
        "Protocol Buffers",
      ],
    },
    {
      label: "AI Engineering",
      items: [
        "Claude API",
        "LLM evaluation & guardrails",
        "Claude Code",
        "Codex",
        "multi-agent workflows",
      ],
    },
  ],
} as const satisfies Omit<Resume, "pdf">;

export function month(value: string) {
  const [year, number] = value.split("-");
  const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return names[Number(number) - 1] + " " + year;
}

export function projectId(name: string) {
  return name.toLowerCase().replaceAll(" ", "-");
}
