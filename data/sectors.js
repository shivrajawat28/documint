export const SECTORS = [
  {
    key: "technology",
    label: "Technology",
    code: "TECH",
    description: "SaaS, AI, product, and startup operating documents.",
  },
  {
    key: "legal",
    label: "Legal",
    code: "LEGAL",
    description: "Agreements, MoUs, compliance packets, and legal reviews.",
  },
  {
    key: "manufacturing",
    label: "Manufacturing",
    code: "MFG",
    description: "Work orders, purchase flows, QA checklists, and vendor docs.",
  },
  {
    key: "finance",
    label: "Finance",
    code: "FIN",
    description: "Invoices, statements, audit packs, and payment schedules.",
  },
];

export function getSectorByKey(sectorKey) {
  return SECTORS.find((sector) => sector.key === sectorKey) ?? SECTORS[0];
}
