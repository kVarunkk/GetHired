import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bonusOffered,
  ONBOARDING_BONUS_CREDITS,
  ONBOARDING_FREE_PARSES,
  ONBOARDING_V2_ENABLED,
} from "./onboarding-config";

const sql = readFileSync("supabase/after_deploy/20261203160000_onboarding_credits.sql", "utf8");

describe("onboarding credits (OB-REQ-007)", () => {
  it("grants the same bonus in SQL as the app says", () => {
    expect(sql).toContain(`v_bonus := ${ONBOARDING_BONUS_CREDITS};`);
  });

  it("allows the same number of free parses in SQL", () => {
    expect(sql).toContain(`free_parses_used < ${ONBOARDING_FREE_PARSES}`);
  });

  it("promises the bonus only with the flag on, to someone eligible", () => {
    expect(bonusOffered(true)).toBe(ONBOARDING_V2_ENABLED);
    expect(bonusOffered(false)).toBe(false);
  });
});
