type Month =
  `${number}-${"01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11" | "12"}`;

type Education = {
  id: string;
  institution: string;
  degree: "M.S." | "B.S.";
  field: string;
  concentration?: string;
  topics: readonly string[];
} & (
  | { status: "in-progress"; start: Month; expectedEnd: Month; end?: never }
  | { status: "completed"; start?: Month; end: Month; expectedEnd?: never }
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
  projectIds: readonly ["under-wraps", "rewind-rumble"];
  skillGroups: readonly {
    label: "Languages" | "Web & Data" | "Systems & Testing";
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
        "Engineered Python/OpenCV camera barcode and photo-verification checks, concurrent Snowflake/SQL lookup tools, and pandas pipeline aggregation across lab teams.",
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
        "Replaced paper post-run evaluation forms with an internal database-backed web app for searchable records and set up the team's GitHub repository.",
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
      id: "asu",
      institution: "Arizona State University",
      degree: "B.S.",
      field: "Biological Sciences",
      concentration: "Genetics, Cell & Developmental Biology",
      status: "completed",
      end: "2022-05",
      topics: [],
    },
  ],
  projectIds: ["under-wraps", "rewind-rumble"],
  skillGroups: [
    {
      label: "Languages",
      items: ["Python", "TypeScript/JavaScript", "SQL", "C/C++", "Rust"],
    },
    {
      label: "Web & Data",
      items: [
        "React",
        "Next.js",
        "Node.js",
        "FastAPI",
        "PostgreSQL",
        "Drizzle",
        "Snowflake",
        "pandas",
        "OpenCV",
      ],
    },
    {
      label: "Systems & Testing",
      items: [
        "Linux",
        "Docker",
        "gRPC",
        "Playwright",
        "pytest",
        "GitHub Actions",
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
