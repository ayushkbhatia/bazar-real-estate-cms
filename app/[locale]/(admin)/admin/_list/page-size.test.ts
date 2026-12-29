import { describe, expect, it } from "vitest";
import { fetchListPage, listHref, parsePage, parsePageSize } from "./page-size";

describe("admin list paging", () => {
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

  it("reads one page, or every row in as many requests as that takes", async () => {
    const all = Array.from({ length: 2300 }, (_, i) => i);
    const asked: number[] = [];
    const read = async ({ limit, offset }: { limit: number; offset: number }) => {
      asked.push(offset);
      return { rows: all.slice(offset, offset + limit), total: all.length };
    };

    const third = await fetchListPage({ per: 100, page: 3 }, read);
    expect(third.rows).toEqual(all.slice(200, 300));
    expect(third.total).toBe(2300);

    asked.length = 0;
    expect((await fetchListPage({ per: "all", page: 1 }, read)).rows).toEqual(all);
    expect(asked).toEqual([0, 1000, 2000]);
  });
});
