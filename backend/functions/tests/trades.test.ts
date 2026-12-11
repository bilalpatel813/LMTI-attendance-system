/** 
 * Unit tests for Trade Cloud Functions. 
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
  createTrade,
  listTrades,
  updateTrade,
} from "../src/trades";

const mockedAuth = adminAuth as unknown as {
  getUser: jest.Mock;
  updateUser: jest.Mock;
  createUser: jest.Mock;
  deleteUser: jest.Mock;
};
const mockedDb = adminDb as unknown as { collection: jest.Mock };

const auditLogAddMock = jest.fn(async () => ({ id: "audit-1" }));
const defaultTradeData = {
  id: "TRADE1",
  code: "T1",
  name: "Trade One",
  fullName: "Trade Number One",
  level: "Level 1",
  capacity: 30,
  status: "ACTIVE",
};
let tradeStore: Record<string, any>;
let mockStudentsCount = 0;
let tradesDocRefMock: {
  get: jest.Mock;
  set: jest.Mock;
  update: jest.Mock;
};

function tradeSnapshot() {
  const docs = [
    { id: "TRADE1", data: () => ({ ...tradeStore }) },
  ];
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

function studentsSnapshot() {
  const docs = Array.from({ length: mockStudentsCount }, () => ({
    id: "student-x",
    data: () => ({ tradeId: "TRADE1" }),
  }));
  return {
    docs,
    empty: docs.length === 0,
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

  tradeStore = { ...defaultTradeData };
  mockStudentsCount = 0;

  tradesDocRefMock = {
    get: jest.fn(async () => ({
      exists: true,
      id: "TRADE1",
      data: () => ({ ...tradeStore }),
    })),
    set: jest.fn(async (data: Record<string, any>) => {
      tradeStore = { ...tradeStore, ...data };
    }),
    update: jest.fn(async (data: Record<string, any>) => {
      tradeStore = { ...tradeStore, ...data };
    }),
  };

  const genericDoc = () => ({
    get: jest.fn(async () => ({ exists: true, data: () => ({}) })),
    set: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
  });

  mockedDb.collection.mockImplementation((path: string) => {
    if (path === "audit_logs") {
      return { add: auditLogAddMock, doc: jest.fn(genericDoc), get: jest.fn(async () => emptySnapshot()), where: jest.fn().mockReturnThis() };
    }
    if (path === "trades") {
      const col: any = {
        doc: jest.fn((id: string) => tradesDocRefMock),
        get: jest.fn(async () => tradeSnapshot()),
      };
      col.where = jest.fn((field: string) => ({
        get: jest.fn(async () => (field === "status" ? tradeSnapshot() : emptySnapshot())),
        where: jest.fn().mockReturnThis(),
      }));
      return col;
    }
    if (path === "students") {
      const studentsCollection: any = {
        doc: jest.fn(genericDoc),
        get: jest.fn(async () => studentsSnapshot()),
      };
      studentsCollection.where = jest.fn(() => ({
        get: jest.fn(async () => studentsSnapshot()),
        where: jest.fn().mockReturnThis(),
      }));
      studentsCollection.add = jest.fn().mockResolvedValue({ id: "student-1" });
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
    if (path === "batches") {
      return {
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
          update: jest.fn().mockResolvedValue(undefined),
          set: jest.fn().mockResolvedValue(undefined),
        })),
        where: jest.fn().mockReturnThis(),
        get: jest.fn(async () => emptySnapshot()),
        add: jest.fn().mockResolvedValue({ id: "batch-1" }),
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

describe("Trades - Cloud Functions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createTrade", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        createTrade.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("rejects non-principal callers", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "t@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        createTrade.run(requestWith({ }))
      ).rejects.toThrow("Insufficient permissions");
    });

    it("creates trade successfully with PRINCIPAL", async () => {
      mockPrincipalCaller();
      const result = await createTrade.run(
        requestWith({
          code: "TRADE1",
          name: "Trade One",
          fullName: "Trade Number One",
          level: "Level 1",
          capacity: 30,
        })
      );
      expect(result.id).toBe("TRADE1");
      expect(result.capacity).toBe(30);
    });

    it("rejects missing trade code", async () => {
      await expect(
        createTrade.run(requestWith({ name: "Trade One" }))
      ).rejects.toThrow("Trade code is required.");
    });

    it("rejects invalid capacity (below 1)", async () => {
      await expect(
        createTrade.run(
          requestWith({
            code: "TRADE1",
            name: "Trade One",
            capacity: 0,
          })
        )
      ).rejects.toThrow("Trade capacity must be at least 1.");
    });
  });

  describe("listTrades", () => {
    it("rejects unauthenticated requests", async () => {
      await expect(
        listTrades.run(requestWith({ }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to see all trades with enrollment counts", async () => {
      const result = await listTrades.run(requestWith({ }));
      expect(result.trades).toBeDefined();
      expect(result.trades.length).toBeGreaterThan(0);
    });

    it("allows filtering by status for PRINCIPAL", async () => {
      const result = await listTrades.run(
        requestWith({ status: "ACTIVE" })
      );
      expect(result.trades).toBeDefined();
    });

    it("allows STUDENT to read trades for reference", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "student-1",
        email: "student@iti.edu",
        customClaims: { role: "STUDENT" },
      } as any);
      const result = await listTrades.run(requestWith({ }));
      expect(result.trades).toBeDefined();
      expect(result.trades.length).toBeGreaterThan(0);
    });
  });

  describe("updateTrade", () => {
    beforeEach(() => {
      tradeStore = { ...defaultTradeData };
      mockStudentsCount = 0;
    });

    it("rejects unauthenticated requests", async () => {
      await expect(
        updateTrade.run(requestWith({ tradeId: "TRADE1" }, null))
      ).rejects.toThrow("Authentication required.");
    });

    it("allows PRINCIPAL to update trade capacity", async () => {
      const result = await updateTrade.run(
        requestWith({
          tradeId: "TRADE1",
          capacity: 25,
        })
      );
      expect(result.id).toBe("TRADE1");
      expect(result.capacity).toBe(25);
    });

    it("validates capacity against existing enrollment", async () => {
      mockStudentsCount = 10;

      await expect(
        updateTrade.run(
          requestWith({
            tradeId: "TRADE1",
            capacity: 5, // too low
          })
        )
      ).rejects.toThrow("Trade capacity reduced to 5 but 10 students are already enrolled.");
    });

    it("allows capacity increase", async () => {
      const result = await updateTrade.run(
        requestWith({
          tradeId: "TRADE1",
          capacity: 50,
        })
      );
      expect(result.capacity).toBe(50);
    });

    it("blocks non-PRINCIPAL from updating trades", async () => {
      mockedAuth.getUser.mockResolvedValue({
        uid: "teacher-1",
        email: "teacher@iti.edu",
        customClaims: { role: "TEACHER" },
      } as any);
      await expect(
        updateTrade.run(requestWith({ tradeId: "TRADE1" }))
      ).rejects.toThrow("Insufficient permissions");
    });
  });
});