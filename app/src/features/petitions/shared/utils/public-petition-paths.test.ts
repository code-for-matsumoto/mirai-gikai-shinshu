import { describe, expect, it } from "vitest";
import {
  getPublicPathsForPetitions,
  getPublicPetitionPath,
} from "./public-petition-paths.ts";

const session = { id: 3, kind: "regular" as const, year: 2026, month: 11 };

describe("getPublicPetitionPath", () => {
  it("会期の slug と、区分・受理番号から作る（DB の id は使わない）", () => {
    expect(
      getPublicPetitionPath({
        petition: { id: 99, kind: "chinjo", number: 806 },
        session,
      })
    ).toBe("/sessions/2026-11-regular/petitions/chin-806");
  });
});

describe("getPublicPathsForPetitions", () => {
  it("会期のページ・一覧・詳細を、重ならないように返す", () => {
    expect(
      getPublicPathsForPetitions([
        { petition: { id: 1, kind: "seigan", number: 16 }, session },
        { petition: { id: 2, kind: "chinjo", number: 740 }, session },
      ])
    ).toEqual([
      "/sessions/2026-11-regular",
      "/sessions/2026-11-regular/petitions",
      "/sessions/2026-11-regular/petitions/sei-16",
      "/sessions/2026-11-regular/petitions/chin-740",
    ]);
  });
});
