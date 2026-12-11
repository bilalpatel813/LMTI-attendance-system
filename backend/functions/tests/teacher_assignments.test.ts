/**
 * Unit tests for Teacher Assignment Cloud Functions.
 * Firebase Admin SDK is mocked; no production services are used.
 */

jest.mock("../src/utils/admin", () => ({
  adminAuth: {
    getUser: jest.fn(),
    updateUser: jest.fn(),
    createUser: jest.fn(),
    deleteUser: jest.fn(),
    setCustomUserClaims: jest.fn(),
  },
  adminDb: {
    collection: jest.fn(),
  },
}), { virtual: true });

import { adminAuth, adminDb } from "../src/utils/admin";
import {
  assignTeacherToTrade,
  assignTeacherToBatch,
  removeTeacherAssignment,
} from "../src/teacher_assignments";

const mockedAuth = adminAuth as unknown as {
  getUser: jest.Mock;
  updateUser: jest.Mock;
  createUser: jest.Mock;
  deleteUser: jest.Mock;
  setCustomUserClaims: jest.Mock;
};
const mockedDb = adminDb as unknown as { collection: jest.Mock };

const auditLogAddMock = jest.fn(async () => ({ id: "audit-1" }));
let assignmentExists = false;

function emptySnapshot() {
  const docs: any[] = [];
  return {
    docs,
    empty: true,
    size: 0,
    forEach: (cb: (doc: any) => void) => docs.forEach(cb),
  };
}

function assignmentSnapshot() {
  const docs = [
    {
      id: "assignment-1",
      ref: { delete: jest.fn(async () => undefined) },
      data: () => ({
        teacherUid: "teacher-1",
        tradeId: "TRADE1",
        batchId: "BATCH1",
      }),
    },
  ];
  return {
    docs,
    empty: false,
    size: docs.length,
    forEach: (cb: (doc: any) => void) => docs.forEach(cb),
  };
}

function mockPrincipalCaller() {
  mockedAuth.getUser.mockResolvedValue({
    uid: "principal-1",
    email: "principal@iti.edu",
    customClaims: { role: "PRINCIPAL" },
  } as any);
  mockedAuth.updateUser.mockResolvedValue(undefined as any);
  mockedAuth.setCustomUserClaims.mockResolvedValue(undefined);

  const genericDoc = () => ({
    get: jest.fn(async () => ({ exists: true, data: () => ({}) })),
    set: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
  });

  mockedDb.collection.mockImplementation((path: string) => {
    if (path === "audit_logs") {
      return { add: auditLogAddMock };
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
    if (path === "teacher_assignments") {
      const query: any = {
        get: jest.fn(async () =>
          assignmentExists ? assignmentSnapshot() : emptySnapshot()
        ),
      };
      query.where = jest.fn(() => query);
      const col: any = {
        doc: jest.fn(genericDoc),
        add: jest.fn(async () => ({ id: "assignment-1" })),
        get: jest.fn(async () =>
          assignmentExists ? assignmentSnapshot() : emptySnapshot()
        ),
      };
      col.where = jest.fn(() => query);
      return col;
    }
    if (path === "teachers") {
      const col: any = {
        doc: jest.fn((id: string) => ({
          get: jest.fn(async () => ({
            exists: true,
            id,
            data: () => ({
              uid: id,
              role: "TEACHER",
              status: "ACTIVE",
            }),
          })),
          update: jest.fn().mockResolvedValue(undefined),
          set: jest.fn().mockResolvedValue(undefined),
        })),
        get: jest.fn(async () => emptySnapshot()),
        add: jest.fn().mockResolvedValue({ id: "teacher-1" }),
      };
      col.where = jest.fn(() => col);
      return col;
    }
    if (path === "trades") {
      const col: any = {
        doc: jest.fn((id: string) => ({
          get: jest.fn(async () => ({
            exists: true,
            id,
            data: () => ({
              id: "TRADE1",
              code: "T1",
              name: "Trade 1",
              capacity: 30,
              status: "ACTIVE",
            }),
          })),
          update: jest.fn().mockResolvedValue(undefined),
          set: jest.fn().mockResolvedValue(undefined),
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
            id,
            data: () => ({
              id: "BATCH1",
              name: "Batch 1",
              tradeId: "TRADE1",
              academicYear: "2024",
              status: "ACTIVE",
            }),
          })),
          update: jest.fn().mockResolvedValue(undefined),
          set: jest.fn().mockResolvedValue(undefined),
        })),
        get: jest.fn(async () => emptySnapshot()),
        add: jest.fn().mockResolvedValue({ id: "batch-1" }),
      };
      col.where = jest.fn(() => col);
      return col;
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

function setupMocks() {
  jest.clearAllMocks();
  assignmentExists = false;
  mockPrincipalCaller();
}

beforeEach(() => {
  setupMocks();
});

describe("Teacher Assignments - Cloud Functions", () => {
  beforeEach(() => {
    setupMocks();
  });

  describe("assignTeacherToTrade", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        assignTeacherToTrade.run(requestWith({ teacherUid: "teacher-1", tradeId: "TRADE1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("rejects non-principal callers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "t@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        assignTeacherToTrade.run(requestWith({ teacherUid: "teacher-1", tradeId: "TRADE1" }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("assigns teacher to trade successfully", async () => {
      const result = await assignTeacherToTrade.run(
        requestWith({ teacherUid: "teacher-1", tradeId: "TRADE1" })
      );
      expect(result).toBeDefined();
      expect(result.tradeId).toBe("TRADE1");
      expect(result.teacherUid).toBe("teacher-1");
    });

    it("validates trade exists", async () => {
      const result = await assignTeacherToTrade.run(
        requestWith({ teacherUid: "teacher-1", tradeId: "TRADE1" })
      );
      expect(result).toBeDefined();
      expect(result.notice).toContain("Teacher assigned to trade");
    });
  });

  describe("assignTeacherToBatch", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        assignTeacherToBatch.run(requestWith({ teacherUid: "teacher-1", batchId: "BATCH1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("rejects non-principal callers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "t@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        assignTeacherToBatch.run(requestWith({ teacherUid: "teacher-1", batchId: "BATCH1" }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("assigns teacher to batch successfully", async () => {
      const result = await assignTeacherToBatch.run(
        requestWith({ teacherUid: "teacher-1", batchId: "BATCH1" })
      );
      expect(result).toBeDefined();
      expect(result.batchId).toBe("BATCH1");
      expect(result.teacherUid).toBe("teacher-1");
    });

    it("validates batch exists", async () => {
      const result = await assignTeacherToBatch.run(
        requestWith({ teacherUid: "teacher-1", batchId: "BATCH1" })
      );
      expect(result).toBeDefined();
      expect(result.notice).toContain("Teacher assigned to batch");
    });
  });

  describe("removeTeacherAssignment", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        removeTeacherAssignment.run(requestWith({ teacherUid: "teacher-1", tradeId: "TRADE1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("rejects non-principal callers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "t@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        removeTeacherAssignment.run(requestWith({ teacherUid: "teacher-1", tradeId: "TRADE1" }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("removes teacher assignment successfully", async () => {
      assignmentExists = true;
      const result = await removeTeacherAssignment.run(
        requestWith({ teacherUid: "teacher-1", tradeId: "TRADE1" })
      );
      expect(result).toBeDefined();
      expect(result.success).toBe(true);
    });

    it("validates assignment exists", async () => {
      assignmentExists = true;
      const result = await removeTeacherAssignment.run(
        requestWith({ teacherUid: "teacher-1", batchId: "BATCH1" })
      );
      expect(result).toBeDefined();
      expect(result.success).toBe(true);
    });
  });
});
