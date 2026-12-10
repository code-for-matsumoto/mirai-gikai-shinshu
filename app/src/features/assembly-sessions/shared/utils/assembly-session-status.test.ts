import { describe, expect, it } from "vitest";
import {
  getAssemblySessionStatus,
  pickFeaturedSession,
} from "./assembly-session-status.ts";

const november = {
  name: "11月",
  openedOn: "2026-11-26",
  closedOn: "2026-12-11",
};
const september = {
  name: "9月",
  openedOn: "2026-09-24",
  closedOn: "2026-10-14",
};
const june = { name: "6月", openedOn: "2026-06-18", closedOn: "2026-07-03" };
const nextFebruary = {
  name: "2月",
  openedOn: "2027-02-15",
  closedOn: null,
};

describe("getAssemblySessionStatus", () => {
  it.each([
    ["2026-11-25", "upcoming"],
    ["2026-11-26", "in_session"],
    ["2026-12-10", "in_session"],
    ["2026-12-11", "in_session"],
    ["2026-12-12", "closed"],
  ] as const)("%s は %s", (today, expected) => {
    expect(getAssemblySessionStatus(november, today)).toBe(expected);
  });

  it("閉会日が決まっていなければ、開会したあとは会期中", () => {
    expect(getAssemblySessionStatus(nextFebruary, "2027-03-01")).toBe(
      "in_session"
    );
  });

  it("開会日が決まっていなければ、日程未定", () => {
    expect(
      getAssemblySessionStatus({ openedOn: null, closedOn: null }, "2026-12-10")
    ).toBe("unknown");
  });
});

describe("pickFeaturedSession", () => {
  const sessions = [nextFebruary, november, september, june];

  it("会期中のものを選ぶ", () => {
    expect(pickFeaturedSession(sessions, "2026-12-10")?.name).toBe("11月");
  });

  it("会期中のものがなければ、直近に閉会したものを選ぶ", () => {
    expect(pickFeaturedSession(sessions, "2026-11-01")?.name).toBe("9月");
    expect(pickFeaturedSession(sessions, "2027-01-10")?.name).toBe("11月");
  });

  it("どれも開会前なら、いちばん早いものを選ぶ", () => {
    expect(pickFeaturedSession(sessions, "2026-01-01")?.name).toBe("6月");
  });

  it("会期がなければ null", () => {
    expect(pickFeaturedSession([], "2026-12-10")).toBeNull();
  });
});
