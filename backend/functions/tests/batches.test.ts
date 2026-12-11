/** 
 * Unit tests for Batch/Class Cloud Functions. 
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
  createBatch,
  listBatches,
  updateBatch,
} from "../src/classes";

const mockedAuth = adminAuth as unknown as {
  getUser: jest.Mock;
  updateUser: jest.Mock;
  createUser: jest.Mock;
  deleteUser: jest.Mock;
};
const mockedDb = adminDb as unknown as { collection: jest.Mock };

const auditLogAddMock = jest.fn(async () => ({ id: "audit-1" }));
const defaultBatchData = {
  id: "BATCH1",
  name: "Batch One",
  tradeId: "TRADE1",
  academicYear: "2024",
  status: "ACTIVE",
};
let batchStore: Record<string, any>;
let batchesDocRefMock: {
  get: jest.Mock;
  set: jest.Mock;
  update: jest.Mock;
};

function batchesSnapshot() {
  const docs = [{ id: "BATCH1", data: () => ({ ...batchStore }) }];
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

  batchStore = { ...defaultBatchData };

  batchesDocRefMock = {
    get: jest.fn(async () => ({
      exists: true,
      id: "BATCH1",
      data: () => ({ ...batchStore }),
    })),
    set: jest.fn(async (data: Record<string, any>) => {
      batchStore = { ...batchStore, ...data };
    }),
    update: jest.fn(async (data: Record<string, any>) => {
      batchStore = { ...batchStore, ...data };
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
    if (path === "batches") {
      const col: any = {
        doc: jest.fn((id: string) => batchesDocRefMock),
        get: jest.fn(async () => batchesSnapshot()),
        add: jest.fn().mockResolvedValue({ id: "batch-1" }),
      };
      col.where = jest.fn(() => col);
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
    if (path === "students") {
      const studentsCollection: any = {
        doc: jest.fn(genericDoc),
        get: jest.fn(async () => emptySnapshot()),
        add: jest.fn().mockResolvedValue({ id: "student-1" }),
      };
      studentsCollection.where = jest.fn(() => studentsCollection);
      return studentsCollection;
    }
    if (path === "teacher_assignments") {
      const assignmentsCollection: any = {
        doc: jest.fn(genericDoc),
        get: jest.fn(async () => emptySnapshot()),
      };
      assignmentsCollection.where = jest.fn(() => ({
        get: jest.fn(async () => emptySnapshot()),
      }));
      return assignmentsCollection;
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

describe("Batches - Cloud Functions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createBatch", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        createBatch.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("rejects non-principal callers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "t@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        createBatch.run(requestWith({ }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("creates batch successfully with PRINCIPAL", async () => {
      mockPrincipalCaller();
      const result = await createBatch.run(
        requestWith({
          batchId: "BATCH1",
          name: "Batch One",
          tradeId: "TRADE1",
          academicYear: "2024",
        })
      );
      expect(result.id).toBe("BATCH_ONE");
      expect(result.name).toBe("Batch One");
    });

    it("rejects missing batch name", async () => {
      await expect(
        createBatch.run(requestWith({ tradeId: "TRADE1" }))
      ).rejects.toThrow("Batch name is required.");
    });
  });

  describe("listBatches", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        listBatches.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to see all batches with trade filtering", async () => {
      const result = await listBatches.run(
        requestWith({ tradeId: "TRADE1" })
      );
      expect(result.batches).toBeDefined();
    });

    it("allows TEACHER to see batches within assigned trades", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      const result = await listBatches.run(
        requestWith({ tradeId: "TRADE1" })
      );
      expect(result.batches).toBeDefined();
    });

    it("blocks STUDENT from listing batches", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "student-1",
        email: "student@iti.edu",
        customClaims: { role: "STUDENT" },
      } as any);
      await expect(
        listBatches.run(requestWith({ }))
      ).rejects.toThrow("Students cannot list batches.");
    });
  });

  describe("updateBatch", () => {
    beforeEach(() => {
      batchStore = { ...defaultBatchData };
    });

    it("rejects unauthenticated requests", async () => {
      await expect(
        updateBatch.run(requestWith({ batchId: "BATCH1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to update batch", async () => {
      const result = await updateBatch.run(
        requestWith({
          batchId: "BATCH1",
          name: "Updated Batch",
          status: "INACTIVE",
        })
      );
      expect(result.name).toBe("Updated Batch");
      expect(result.status).toBe("INACTIVE");
    });

    it("blocks non-PRINCIPAL from updating batches", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        updateBatch.run(requestWith({ batchId: "BATCH1" }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("validates status value", async () => {
      await expect(
        updateBatch.run(
          requestWith({
            batchId: "BATCH1",
            status: "INVALID",
          })
        )
      ).rejects.toThrow("Invalid status");
    });
  });
});