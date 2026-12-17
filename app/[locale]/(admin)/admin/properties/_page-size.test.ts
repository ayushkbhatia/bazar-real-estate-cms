import { describe, expect, it } from "vitest";
import { listHref, parsePage, parsePageSize } from "./_page-size";

describe("admin properties paging", () => {
  it("accepts only the offered page sizes", () => {
    expect(parsePageSize("25")).toBe(25);
    expect(parsePageSize("all")).toBe("all");
    expect(parsePageSize("7")).toBe(100);
    expect(parsePageSize(undefined)).toBe(100);
    expect(parsePage("3")).toBe(3);
    expect(parsePage("-1")).toBe(1);
  });

  it("keeps filters and ticked rows, and returns to page 1 on a new size", () => {
    const now = "status=draft&selected=a%2Cb&page=3";
    expect(listHref(now, { page: 2 })).toBe("?status=draft&selected=a%2Cb&page=2");
    expect(listHref(now, { per: "all" })).toBe("?status=draft&selected=a%2Cb&per=all");
    expect(listHref("per=25&page=2", { per: 100 })).toBe("?");
  });
});
