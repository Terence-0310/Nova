import { describe, expect, it } from "vitest";
import { shapeFor } from "@/lib/nav-shape";

describe("skeleton chuyển trang chậm: hình dạng theo trang đích", () => {
  it("khớp bố cục thật của từng nhóm trang", () => {
    expect(shapeFor("/")).toBe("dashboard");
    expect(shapeFor("/analytics")).toBe("dashboard");
    expect(shapeFor("/planner")).toBe("planner");
    expect(shapeFor("/modules")).toBe("grid");
    expect(shapeFor("/rewards")).toBe("grid");
    expect(shapeFor("/modules/sql-database-basics")).toBe("reading");
    expect(shapeFor("/lessons/abc")).toBe("reading");
    expect(shapeFor("/notifications")).toBe("list");
    expect(shapeFor("/settings")).toBe("list");
  });
});
