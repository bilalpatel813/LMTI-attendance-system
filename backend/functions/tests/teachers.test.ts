/** 
 * Unit tests for Teacher Cloud Functions. 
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
import { getCallerUser, requirePrincipal } from "../src/utils/authz";
import {
  createTeacher,
  listTeachers,
  updateTeacher,
  softDeleteTeacher,
} from "../src/teachers";

const mockedAuth = adminAuth as unknown as {
  getUser: jest.Mock;
  updateUser: jest.Mock;
  createUser: jest.Mock;
  deleteUser: jest.Mock;
  setCustomUserClaims: jest.Mock;
};
const mockedDb = adminDb as unknown as { collection: jest.Mock };

const auditLogAddMock = jest.fn(async () => ({ id: "audit-1" }));
const defaultTeacherData = {
  uid: "teacher-1",
  name: "Test Teacher",
  email: "teacher@iti.edu",
  tradeId: "TRADE1",
  batchId: "BATCH1",
  status: "ACTIVE",
  createdAt: new Date(),
};
let teacherStore: Record<string, any>;
let teachersDocRefMock: {
  get: jest.Mock;
  set: jest.Mock;
  update: jest.Mock;
};

function teachersSnapshot() {
  const docs = [{ id: "teacher-1", data: () => ({ ...teacherStore }) }];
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

  mockedAuth.createUser.mockResolvedValue({
    uid: "teacher-1",
    email: "teacher.test@iti.edu",
    customClaims: { role: "TEACHER" },
  } as any);
  mockedAuth.setCustomUserClaims.mockResolvedValue(undefined);
  mockedAuth.deleteUser.mockResolvedValue(undefined as any);
  mockedAuth.updateUser.mockResolvedValue(undefined as any);

  teacherStore = { ...defaultTeacherData };

  teachersDocRefMock = {
    get: jest.fn(async () => ({
      exists: true,
      id: "teacher-1",
      data: () => ({ ...teacherStore }),
    })),
    set: jest.fn(async (data: Record<string, any>) => {
      teacherStore = { ...teacherStore, ...data };
    }),
    update: jest.fn(async (data: Record<string, any>) => {
      teacherStore = { ...teacherStore, ...data };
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
    if (path === "teachers") {
      const col: any = {
        doc: jest.fn((id: string) => teachersDocRefMock),
        get: jest.fn(async () => teachersSnapshot()),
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

describe("Teachers - Cloud Functions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createTeacher", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        createTeacher.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("rejects non-principal callers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "t@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        createTeacher.run(requestWith({ }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("creates teacher successfully with PRINCIPAL", async () => {
      mockPrincipalCaller();
      const result = await createTeacher.run(
        requestWith({
          name: "Test Teacher",
          tradeId: "TRADE1",
          batchId: "BATCH1",
        })
      );
      expect(result.uid).toBe("teacher-1");
      expect(result.name).toBe("Test Teacher");
    });

    it("rejects missing teacher name", async () => {
      await expect(
        createTeacher.run(requestWith({ tradeId: "TRADE1" }))
      ).rejects.toThrow("Name is required.");
    });
  });

  describe("listTeachers", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        listTeachers.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to see all teachers", async () => {
      const result = await listTeachers.run(requestWith({ }));
      expect(result.teachers).toBeDefined();
    });

    it("allows TEACHER to see teachers within scope", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      const result = await listTeachers.run(requestWith({ }));
      expect(result.teachers).toBeDefined();
    });

    it("blocks STUDENT from listing teachers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "student-1",
        email: "student@iti.edu",
        customClaims: { role: "STUDENT" },
      } as any);
      await expect(
        listTeachers.run(requestWith({ }))
      ).rejects.toThrow("Students cannot list teachers.");
    });
  });

  describe("updateTeacher", () => {
    beforeEach(() => {
      teacherStore = { ...defaultTeacherData };
    });

    it("rejects unauthenticated requests", async () => {
      await expect(
        updateTeacher.run(requestWith({ teacherUid: "teacher-1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to update teacher", async () => {
      const result = await updateTeacher.run(
        requestWith({
          teacherUid: "teacher-1",
          status: "INACTIVE",
        })
      );
      expect(result.uid).toBe("teacher-1");
      expect(result.status).toBe("INACTIVE");
    });

    it("allows owner teacher to update own record", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      const result = await updateTeacher.run(
        requestWith(
          {
            teacherUid: "teacher-1",
            status: "INACTIVE",
          },
          "teacher-1"
        )
      );
      expect(result.uid).toBe("teacher-1");
    });

    it("blocks other teachers from updating different records", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-2",
        email: "teacher2@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        updateTeacher.run(requestWith({ teacherUid: "teacher-1", status: "INACTIVE" }, "teacher-2"))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("validates status value", async () => {
      await expect(
        updateTeacher.run(
          requestWith({
            teacherUid: "teacher-1",
            status: "INVALID_STATUS",
          })
        )
      ).rejects.toThrow("Invalid status");
    });
  });

  describe("softDeleteTeacher", () => {
    beforeEach(() => {
      teacherStore = { ...defaultTeacherData };
    });

    it("rejects unauthenticated requests", async () => {
      await expect(
        softDeleteTeacher.run(requestWith({ teacherUid: "teacher-1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to soft-delete teacher", async () => {
      mockPrincipalCaller();
      const result = await softDeleteTeacher.run(requestWith({ teacherUid: "teacher-1" }));
      expect(result.uid).toBe("teacher-1");
      expect(result.status).toBe("INACTIVE");
      expect(mockedAuth.updateUser).toHaveBeenCalledWith("teacher-1", { disabled: true });
    });

    it("disables Auth account on soft delete", async () => {
      mockPrincipalCaller();
      const result = await softDeleteTeacher.run(requestWith({ teacherUid: "teacher-1" }));
      expect(mockedAuth.updateUser).toHaveBeenCalledWith("teacher-1", { disabled: true });
    });
  });
});