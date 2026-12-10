import { describe, expect, it } from "vitest";
import {
  isDeployTarget,
  resolveDeployTarget,
  WORKER_NAMES,
} from "./deploy-target.ts";

describe("isDeployTarget", () => {
  it("staging と production だけを通す", () => {
    expect(isDeployTarget("staging")).toBe(true);
    expect(isDeployTarget("production")).toBe(true);
    expect(isDeployTarget("Production")).toBe(false);
    expect(isDeployTarget("local")).toBe(false);
    expect(isDeployTarget("")).toBe(false);
  });
});

describe("resolveDeployTarget", () => {
  it("指定がなければ staging にする", () => {
    expect(resolveDeployTarget(undefined)).toBe("staging");
    expect(resolveDeployTarget("")).toBe("staging");
  });

  it("指定された値をそのまま返す", () => {
    expect(resolveDeployTarget("staging")).toBe("staging");
    expect(resolveDeployTarget("production")).toBe("production");
  });

  it("知らない値はエラーにする", () => {
    expect(() => resolveDeployTarget("prod")).toThrow("DEPLOY_TARGET");
  });
});

describe("WORKER_NAMES", () => {
  it("デプロイ先ごとに別の名前にする", () => {
    expect(WORKER_NAMES.staging).not.toBe(WORKER_NAMES.production);
  });
});
