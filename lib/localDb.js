import { SECTORS, getSectorByKey } from "../data/sectors";

const STORAGE_KEY = "documint.local.db.v2";

export const ROLE_OPTIONS = [
  { value: "user", label: "Startup Founder" },
  { value: "mentor", label: "Mentor" },
  { value: "administrator", label: "Administrator" },
];

export const ROLE_LABELS = ROLE_OPTIONS.reduce((labels, role) => {
  labels[role.value] = role.label;
  return labels;
}, {});

export const DOCUMENT_STATUSES = {
  pending_review: "Pending Review",
  approved: "Approved",
  changes_requested: "Needs Changes",
};

export const DEMO_ACCOUNTS = [
  { email: "founder@documint.local", password: "founder123", role: ROLE_LABELS.user },
  { email: "mentor@documint.local", password: "mentor123", role: ROLE_LABELS.mentor },
  { email: "admin@documint.local", password: "admin123", role: ROLE_LABELS.administrator },
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function sortDocuments(documents) {
  return [...documents].sort((leftDocument, rightDocument) =>
    rightDocument.createdAt.localeCompare(leftDocument.createdAt),
  );
}

function sortTemplates(templates) {
  return [...templates].sort((leftTemplate, rightTemplate) => {
    if (leftTemplate.sectorLabel === rightTemplate.sectorLabel) {
      return leftTemplate.name.localeCompare(rightTemplate.name);
    }

    return leftTemplate.sectorLabel.localeCompare(rightTemplate.sectorLabel);
  });
}

function createDefaultDb() {
  const createdAt = "2026-04-08T00:00:00.000Z";

  return {
    users: [
      {
        id: "USR-1001",
        name: "Aarav Founder",
        email: "founder@documint.local",
        password: "founder123",
        role: "user",
        createdAt,
      },
      {
        id: "MEN-1001",
        name: "Meera Mentor",
        email: "mentor@documint.local",
        password: "mentor123",
        role: "mentor",
        createdAt,
      },
      {
        id: "ADM-1001",
        name: "Admin Operations",
        email: "admin@documint.local",
        password: "admin123",
        role: "administrator",
        createdAt,
      },
    ],
    documents: [],
    templates: [],
    session: { userId: null },
    counters: {
      users: {
        user: 1001,
        mentor: 1001,
        administrator: 1001,
      },
      documentsBySector: SECTORS.reduce((accumulator, sector) => {
        accumulator[sector.code] = 0;
        return accumulator;
      }, {}),
      templates: 0,
    },
  };
}

function readDb() {
  const defaultDb = createDefaultDb();

  if (!canUseStorage()) {
    return defaultDb;
  }

  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY);
    return rawValue ? JSON.parse(rawValue) : defaultDb;
  } catch (error) {
    return defaultDb;
  }
}

function writeDb(db) {
  const normalizedDb = clone(db);

  if (canUseStorage()) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedDb));
  }

  return normalizedDb;
}

function normalizeDb(rawDb) {
  const defaultDb = createDefaultDb();
  const incomingDb = rawDb ?? {};

  return {
    users: Array.isArray(incomingDb.users) ? clone(incomingDb.users) : defaultDb.users,
    documents: Array.isArray(incomingDb.documents) ? clone(incomingDb.documents) : [],
    templates: Array.isArray(incomingDb.templates) ? clone(incomingDb.templates) : [],
    session:
      incomingDb.session && typeof incomingDb.session === "object"
        ? { userId: incomingDb.session.userId ?? null }
        : defaultDb.session,
    counters: {
      users: {
        ...defaultDb.counters.users,
        ...(incomingDb.counters?.users ?? {}),
      },
      documentsBySector: {
        ...defaultDb.counters.documentsBySector,
        ...(incomingDb.counters?.documentsBySector ?? {}),
      },
      templates:
        typeof incomingDb.counters?.templates === "number"
          ? incomingDb.counters.templates
          : defaultDb.counters.templates,
    },
  };
}

function sanitizeUser(user) {
  if (!user) {
    return null;
  }

  const { password, ...safeUser } = user;
  return safeUser;
}

function getStatusLabel(status) {
  return DOCUMENT_STATUSES[status] ?? DOCUMENT_STATUSES.pending_review;
}

function getCurrentUserFromDb(db) {
  return db.users.find((user) => user.id === db.session.userId) ?? null;
}

function snapshotFromDb(db) {
  const currentUser = getCurrentUserFromDb(db);

  return {
    users: db.users.map(sanitizeUser),
    documents: sortDocuments(db.documents),
    templates: sortTemplates(db.templates),
    currentUser: sanitizeUser(currentUser),
  };
}

function commit(db) {
  const normalizedDb = normalizeDb(db);
  writeDb(normalizedDb);
  return snapshotFromDb(normalizedDb);
}

function buildUserId(role, nextNumber) {
  if (role === "mentor") {
    return `MEN-${nextNumber}`;
  }

  if (role === "administrator") {
    return `ADM-${nextNumber}`;
  }

  return `USR-${nextNumber}`;
}

function buildTemplateId(nextNumber) {
  return `TPL-${String(nextNumber).padStart(4, "0")}`;
}

export function initializeLocalDb() {
  const db = normalizeDb(readDb());
  writeDb(db);
  return snapshotFromDb(db);
}

export function getAppSnapshot() {
  return snapshotFromDb(normalizeDb(readDb()));
}

export function getLandingPageForUser(user) {
  return user?.role === "administrator" ? "profile" : "home";
}

export function signInUser({ email, password }) {
  const db = normalizeDb(readDb());
  const normalizedEmail = email.trim().toLowerCase();
  const user = db.users.find((entry) => entry.email === normalizedEmail);

  if (!user || user.password !== password) {
    return {
      ok: false,
      error: "Email or password is incorrect.",
    };
  }

  db.session.userId = user.id;

  return {
    ok: true,
    user: sanitizeUser(user),
    snapshot: commit(db),
  };
}

export function registerUser({ name, email, password, role }) {
  const db = normalizeDb(readDb());
  const normalizedEmail = email.trim().toLowerCase();

  if (db.users.some((user) => user.email === normalizedEmail)) {
    return {
      ok: false,
      error: "An account with this email already exists.",
    };
  }

  if (!ROLE_LABELS[role]) {
    return {
      ok: false,
      error: "Please select a valid role.",
    };
  }

  const nextNumber = (db.counters.users[role] ?? 1000) + 1;
  db.counters.users[role] = nextNumber;

  const nextUser = {
    id: buildUserId(role, nextNumber),
    name: name.trim(),
    email: normalizedEmail,
    password,
    role,
    createdAt: new Date().toISOString(),
  };

  db.users.unshift(nextUser);
  db.session.userId = nextUser.id;

  return {
    ok: true,
    user: sanitizeUser(nextUser),
    snapshot: commit(db),
  };
}

export function signOutUser() {
  const db = normalizeDb(readDb());
  db.session.userId = null;
  return commit(db);
}

export function createDocumentRequest({ user, sectorKey, docType, template, fileName, fields }) {
  if (!user) {
    return {
      ok: false,
      error: "Please sign in before generating a tracked document.",
    };
  }

  const db = normalizeDb(readDb());
  const sector = getSectorByKey(sectorKey);
  const nextSectorNumber = (db.counters.documentsBySector[sector.code] ?? 0) + 1;
  db.counters.documentsBySector[sector.code] = nextSectorNumber;

  const status = user.role === "administrator" ? "approved" : "pending_review";
  const documentId = `${sector.code}-${String(nextSectorNumber).padStart(4, "0")}`;

  const nextDocument = {
    id: documentId,
    ownerId: user.id,
    ownerName: user.name,
    ownerRole: user.role,
    sectorKey: sector.key,
    sectorLabel: sector.label,
    sectorCode: sector.code,
    docType,
    template,
    fileName,
    fields,
    status,
    statusLabel: getStatusLabel(status),
    approvalNote:
      user.role === "administrator"
        ? "Auto-approved because the request was created by an administrator."
        : "Waiting for administrator review.",
    reviewerId: user.role === "administrator" ? user.id : null,
    reviewedAt: user.role === "administrator" ? new Date().toISOString() : null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  db.documents.unshift(nextDocument);

  const snapshot = commit(db);
  return {
    ok: true,
    document: snapshot.documents.find((document) => document.id === documentId) ?? nextDocument,
    snapshot,
  };
}

export function updateDocumentStatus({ documentId, status, reviewer }) {
  if (reviewer?.role !== "administrator") {
    return {
      ok: false,
      error: "Only administrators can update request statuses.",
    };
  }

  const db = normalizeDb(readDb());
  const documentIndex = db.documents.findIndex((document) => document.id === documentId);

  if (documentIndex === -1) {
    return {
      ok: false,
      error: "Document request not found.",
    };
  }

  db.documents[documentIndex] = {
    ...db.documents[documentIndex],
    status,
    statusLabel: getStatusLabel(status),
    approvalNote:
      status === "approved"
        ? "Approved by the administrator."
        : "Administrator requested another review before release.",
    reviewerId: reviewer.id,
    reviewedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const snapshot = commit(db);

  return {
    ok: true,
    document: snapshot.documents.find((document) => document.id === documentId) ?? null,
    snapshot,
  };
}

export function addSectorTemplate({ user, sectorKey, name }) {
  if (user?.role !== "administrator") {
    return {
      ok: false,
      error: "Only administrators can create sector templates.",
    };
  }

  const trimmedName = name.trim();

  if (!trimmedName) {
    return {
      ok: false,
      error: "Template name is required.",
    };
  }

  const sector = getSectorByKey(sectorKey);
  const db = normalizeDb(readDb());

  const alreadyExists = db.templates.some(
    (template) =>
      template.sectorKey === sector.key &&
      template.name.toLowerCase() === trimmedName.toLowerCase(),
  );

  if (alreadyExists) {
    return {
      ok: false,
      error: "This sector already has a template with the same name.",
    };
  }

  const nextNumber = (db.counters.templates ?? 0) + 1;
  db.counters.templates = nextNumber;

  const nextTemplate = {
    id: buildTemplateId(nextNumber),
    name: trimmedName,
    sectorKey: sector.key,
    sectorLabel: sector.label,
    sectorCode: sector.code,
    createdBy: user.id,
    createdByName: user.name,
    createdAt: new Date().toISOString(),
  };

  db.templates.unshift(nextTemplate);

  return {
    ok: true,
    template: nextTemplate,
    snapshot: commit(db),
  };
}

export function getTemplatesForSector(templates, sectorKey) {
  return sortTemplates(
    templates.filter((template) => template.sectorKey === sectorKey),
  );
}

export function getVisibleDocumentsForUser(user, documents) {
  if (!user) {
    return [];
  }

  if (user.role === "administrator") {
    return sortDocuments(documents);
  }

  return sortDocuments(documents.filter((document) => document.ownerId === user.id));
}

export function getStatusMeta(status) {
  if (status === "approved") {
    return {
      label: DOCUMENT_STATUSES.approved,
      tone: "success",
    };
  }

  if (status === "changes_requested") {
    return {
      label: DOCUMENT_STATUSES.changes_requested,
      tone: "warning",
    };
  }

  return {
    label: DOCUMENT_STATUSES.pending_review,
    tone: "accent",
  };
}
