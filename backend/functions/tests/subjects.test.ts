/** 
 * Unit tests for Subject Cloud Functions. 
 * Firebase Admin SDK is mocked; no production services are used. 
 */

jest.mock("../src/utils/admin", () => ({
  adminAuth: {
    getUser: jest.fn(),
    updateUser: jest.fn(),
    createUser: jest.fn(),
    deleteUser: jest.fn(),
  },
  adminDb: {
    collection: jest.fn(),
  },
}), { virtual: true });

import { adminAuth, adminDb } from "../src/utils/admin";
import { getCallerUser, requirePrincipal } from "../src/utils/authz";
import {
  createSubject,
  listSubjects,
  updateSubject,
  deactivateSubject,
} from "../src/subjects";

const mockedAuth = adminAuth as unknown as {
  getUser: jest.Mock;
  updateUser: jest.Mock;
  createUser: jest.Mock;
  deleteUser: jest.Mock;
};
const mockedDb = adminDb as unknown as { collection: jest.Mock };

const auditLogAddMock = jest.fn(async () => ({ id: "audit-1" }));
const defaultSubjectData = {
  id: "SUBJECT1",
  code: "S1",
  name: "Mathematics",
  tradeId: "TRADE1",
  classBatchId: "BATCH1",
  level: "Level 1",
  status: "ACTIVE",
};
let subjectStore: Record<string, any>;
let subjectsDocRefMock: {
  get: jest.Mock;
  set: jest.Mock;
  update: jest.Mock;
};

function subjectsSnapshot() {
  const docs = [{ id: "SUBJECT1", data: () => ({ ...subjectStore }) }];
  return {
    docs,
    empty: false,
    size: docs.length,
    forEach: (cb: (doc: any) => void) => docs.forEach(cb),
  };
}

function emptySnapshot() {
  const docs: any[] = [];
  return {
    docs,
    empty: true,
    size: 0,
    forEach: (cb: (doc: any) => void) => docs.forEach(cb),
  };
}

function mockPrincipalCaller() {
  mockedAuth.getUser.mockResolvedValue({
    uid: "principal-1",
    email: "principal@iti.edu",
    customClaims: { role: "PRINCIPAL" },
  } as any);

  subjectStore = { ...defaultSubjectData };

  subjectsDocRefMock = {
    get: jest.fn(async () => ({
      exists: true,
      id: "SUBJECT1",
      data: () => ({ ...subjectStore }),
    })),
    set: jest.fn(async (data: Record<string, any>) => {
      subjectStore = { ...subjectStore, ...data };
    }),
    update: jest.fn(async (data: Record<string, any>) => {
      subjectStore = { ...subjectStore, ...data };
    }),
  };

  const genericDoc = () => ({
    get: jest.fn(async () => ({ exists: true, data: () => ({}) })),
    set: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
  });

  mockedDb.collection.mockImplementation((path: string) => {
    if (path === "audit_logs") {
      return { add: auditLogAddMock, doc: jest.fn(genericDoc), get: jest.fn(async () => emptySnapshot()) };
    }
    if (path === "subjects") {
      const col: any = {
        doc: jest.fn((id: string) => subjectsDocRefMock),
        get: jest.fn(async () => subjectsSnapshot()),
        add: jest.fn().mockResolvedValue({ id: "subject-1" }),
      };
      col.where = jest.fn(() => ({
        get: jest.fn(async () => emptySnapshot()),
        where: jest.fn().mockReturnThis(),
      }));
      // listSubjects filters via where on tradeId/status: return populated snapshot there.
      col.where = jest.fn((field: string) => ({
        get: jest.fn(async () => (field === "code" ? emptySnapshot() : subjectsSnapshot())),
        where: jest.fn().mockReturnThis(),
      }));
      return col;
    }
    if (path === "trades") {
      const col: any = {
        doc: jest.fn((id: string) => ({
          get: jest.fn(async () => ({
            exists: true,
            data: () => ({
              id: "TRADE1",
              code: "T1",
              name: "Trade 1",
              fullName: "Trade One",
              level: "Level 1",
              capacity: 30,
              status: "ACTIVE",
            }),
          })),
          set: jest.fn().mockResolvedValue(undefined),
          update: jest.fn().mockResolvedValue(undefined),
        })),
        get: jest.fn(async () => emptySnapshot()),
        add: jest.fn().mockResolvedValue({ id: "trade-1" }),
      };
      col.where = jest.fn(() => col);
      return col;
    }
    if (path === "batches") {
      const col: any = {
        doc: jest.fn((id: string) => ({
          get: jest.fn(async () => ({
            exists: true,
            data: () => ({
              id: "BATCH1",
              name: "Batch 1",
              tradeId: "TRADE1",
              academicYear: "2024",
              status: "ACTIVE",
            }),
          })),
          set: jest.fn().mockResolvedValue(undefined),
          update: jest.fn().mockResolvedValue(undefined),
        })),
        get: jest.fn(async () => emptySnapshot()),
        add: jest.fn().mockResolvedValue({ id: "batch-1" }),
      };
      col.where = jest.fn(() => col);
      return col;
    }
    if (path === "teacher_assignments") {
      const col: any = {
        doc: jest.fn(genericDoc),
        get: jest.fn(async () => emptySnapshot()),
      };
      col.where = jest.fn(() => ({
        get: jest.fn(async () => emptySnapshot()),
      }));
      return col;
    }
    if (path === "users") {
      return {
        doc: jest.fn((id: string) => ({
          get: jest.fn(async () => ({
            exists: true,
            id,
            data: () => ({
              uid: id,
              role: "PRINCIPAL",
              status: "ACTIVE",
            }),
          })),
          update: jest.fn().mockResolvedValue(undefined),
          set: jest.fn().mockResolvedValue(undefined),
        })),
      };
    }
    const fallback: any = {
      doc: jest.fn(genericDoc),
      get: jest.fn(async () => emptySnapshot()),
      add: auditLogAddMock,
    };
    fallback.where = jest.fn(() => fallback);
    return fallback;
  });
}

function requestWith(data: any, authUid: string | null = "principal-1") {
  return { auth: authUid == null ? null : { uid: authUid }, data } as any;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPrincipalCaller();
});

describe("Subjects - Cloud Functions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createSubject", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        createSubject.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("rejects non-principal callers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "t@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        createSubject.run(requestWith({ }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("creates subject successfully with PRINCIPAL", async () => {
      mockPrincipalCaller();
      const result = await createSubject.run(
        requestWith({
          code: "SUBJECT1",
          name: "Mathematics",
          tradeId: "TRADE1",
          classBatchId: "BATCH1",
          level: "Level 1",
        })
      );
      expect(result.id).toBe("SUBJECT1");
      expect(result.name).toBe("Mathematics");
    });

    it("rejects missing subject code", async () => {
      await expect(
        createSubject.run(requestWith({ name: "Mathematics", tradeId: "TRADE1" }))
      ).rejects.toThrow("Subject code is required.");
    });
  });

  describe("listSubjects", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        listSubjects.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to see all subjects with trade filtering", async () => {
      const result = await listSubjects.run(
        requestWith({ tradeId: "TRADE1" })
      );
      expect(result.subjects).toBeDefined();
    });

    it("allows TEACHER to see subjects in assigned trades", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      const result = await listSubjects.run(
        requestWith({ tradeId: "TRADE1" })
      );
      expect(result.subjects).toBeDefined();
    });

    it("blocks STUDENT from listing subjects", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "student-1",
        email: "student@iti.edu",
        customClaims: { role: "STUDENT" },
      } as any);
      await expect(
        listSubjects.run(requestWith({ }))
      ).rejects.toThrow("Students cannot list subjects.");
    });
  });

  describe("updateSubject", () => {
    beforeEach(() => {
      subjectStore = { ...defaultSubjectData };
    });

    it("rejects unauthenticated requests", async () => {
      await expect(
        updateSubject.run(requestWith({ subjectId: "SUBJECT1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to update subject", async () => {
      const result = await updateSubject.run(
        requestWith({
          subjectId: "SUBJECT1",
          name: "Updated Mathematics",
          status: "INACTIVE",
        })
      );
      expect(result.name).toBe("Updated Mathematics");
      expect(result.status).toBe("INACTIVE");
    });

    it("blocks non-PRINCIPAL from updating subjects", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        updateSubject.run(requestWith({ subjectId: "SUBJECT1" }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("validates status value", async () => {
      await expect(
        updateSubject.run(
          requestWith({
            subjectId: "SUBJECT1",
            status: "INVALID",
          })
        )
      ).rejects.toThrow("Invalid status");
    });
  });

  describe("deactivateSubject", () => {
    beforeEach(() => {
      subjectStore = { ...defaultSubjectData };
    });

    it("rejects unauthenticated requests", async () => {
      await expect(
        deactivateSubject.run(requestWith({ subjectId: "SUBJECT1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to deactivate subject", async () => {
      mockPrincipalCaller();
      const result = await deactivateSubject.run(
        requestWith({ subjectId: "SUBJECT1" })
      );
      expect(result.status).toBe("INACTIVE");
      expect(result.id).toBe("SUBJECT1");
    });

    it("blocks non-PRINCIPAL from deactivating subjects", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        deactivateSubject.run(requestWith({ subjectId: "SUBJECT1" }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("sets status to INACTIVE", async () => {
      mockPrincipalCaller();
      const result = await deactivateSubject.run(
        requestWith({ subjectId: "SUBJECT1" })
      );
      expect(result.status).toBe("INACTIVE");
    });
  });
});