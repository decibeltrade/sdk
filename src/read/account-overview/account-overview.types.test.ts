import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  AccountOverviewObjectSchema,
  accountOverviewPerformanceAliases,
  AccountOverviewSchema,
  AccountOverviewWsMessageSchema,
  BorrowLendOverviewSectionSchema,
  isHeldAsNonCollateral,
} from "./account-overview.types";

const BASE_OVERVIEW = {
  owner: "0xa",
  perp_equity_balance: 100,
  unrealized_pnl: 0,
  unrealized_funding_cost: 0,
  cross_margin_ratio: 0,
  maintenance_margin: 0,
  cross_account_leverage_ratio: null,
  volume: null,
  all_time_return: null,
  pnl_90d: null,
  sharpe_ratio: null,
  max_drawdown: null,
  weekly_win_rate_12w: null,
  average_cash_position: null,
  average_leverage: null,
  cross_account_position: 0,
  total_margin: 100,
  usdc_cross_withdrawable_balance: 100,
  usdc_isolated_withdrawable_balance: 0,
  realized_pnl: null,
  liquidation_fees_paid: null,
  liquidation_losses: null,
};

describe("historical compatibility aliases", () => {
  it("keeps legacy fields until a nested performance object is available", () => {
    expect(accountOverviewPerformanceAliases({ pnl_90d: 7, volume: 20 })).toMatchObject({
      pnl_90d: 7,
      volume: 20,
      all_time_return: null,
    });
  });

  it("clears legacy values when performance is explicitly null", () => {
    const aliases = accountOverviewPerformanceAliases({
      performance: null,
      pnl_90d: 7,
      volume: 20,
    });
    expect(Object.values(aliases)).toEqual(Array(8).fill(null));
    expect(accountOverviewPerformanceAliases(undefined)).toEqual(aliases);
  });
});

const BORROW_LEND_SECTION = {
  owner: "0xa",
  rescue_enabled: true,
  held_as_non_collateral: [] as string[],
  debt_usdc: "5000000",
  liquidatable: false,
  pledges: [
    {
      asset: "0xdlp",
      decimals: 6,
      amount: "10000000",
      value_usdc: "10000000",
      max_weighted_value_usdc: "8000000",
      target_weighted_value_usdc: "6000000",
      max_ltv_bps: 8000,
      target_ltv_bps: 6000,
      price_usdc_per_unit: "1000000",
    },
  ],
  collateral_value_usdc: "10000000",
  max_weighted_collateral_usdc: "8000000",
  borrow_capacity_usdc: "1000000",
};

describe("AccountOverviewSchema borrow_lend section", () => {
  it("parses an overview that carries the section", () => {
    const parsed = AccountOverviewSchema.parse({
      ...BASE_OVERVIEW,
      borrow_lend: BORROW_LEND_SECTION,
    });
    expect(parsed.borrow_lend?.pledges[0]?.target_ltv_bps).toBe(6000);
    expect(parsed.borrow_lend?.debt_usdc).toBe("5000000");
  });

  it("parses an overview without the section, as served when borrow/lend is disabled", () => {
    const parsed = AccountOverviewSchema.parse(BASE_OVERVIEW);
    expect(parsed.borrow_lend).toBeUndefined();
  });

  it("accepts a null section", () => {
    expect(
      AccountOverviewSchema.parse({ ...BASE_OVERVIEW, borrow_lend: null }).borrow_lend,
    ).toBeNull();
  });

  it("is inherited by the WS message", () => {
    const { volume: _volume, ...wsOverview } = BASE_OVERVIEW;
    const parsed = AccountOverviewWsMessageSchema.parse({
      account_overview: { ...wsOverview, borrow_lend: BORROW_LEND_SECTION },
    });
    expect(parsed.account_overview.borrow_lend?.liquidatable).toBe(false);
  });
});

describe("BorrowLendOverviewSectionSchema", () => {
  it("rejects a non-boolean rescue_enabled", () => {
    expect(() =>
      BorrowLendOverviewSectionSchema.parse({ ...BORROW_LEND_SECTION, rescue_enabled: "yes" }),
    ).toThrow();
  });

  it.each([true, false])("round-trips a boolean rescue_enabled of %s", (value) => {
    const parsed = BorrowLendOverviewSectionSchema.parse({
      ...BORROW_LEND_SECTION,
      rescue_enabled: value,
    });
    expect(parsed.rescue_enabled).toBe(value);
  });

  it("accepts a lender-only section: null rescue_enabled parses as true and a null pledge price", () => {
    const parsed = BorrowLendOverviewSectionSchema.parse({
      ...BORROW_LEND_SECTION,
      rescue_enabled: null,
      pledges: [{ ...BORROW_LEND_SECTION.pledges[0], price_usdc_per_unit: null }],
    });
    expect(parsed.rescue_enabled).toBe(true);
    expect(parsed.pledges[0]?.price_usdc_per_unit).toBeNull();
  });

  it.each(["0", null])("accepts a pledge price of %s (Delisting / unpriced)", (price) => {
    const parsed = BorrowLendOverviewSectionSchema.parse({
      ...BORROW_LEND_SECTION,
      liquidatable: price === "0",
      pledges: [{ ...BORROW_LEND_SECTION.pledges[0], price_usdc_per_unit: price }],
    });
    expect(parsed.pledges[0]?.price_usdc_per_unit).toBe(price);
  });

  it.each(["-1", "1.5", ""])("rejects a pledge price of %j", (price) => {
    expect(() =>
      BorrowLendOverviewSectionSchema.parse({
        ...BORROW_LEND_SECTION,
        pledges: [{ ...BORROW_LEND_SECTION.pledges[0], price_usdc_per_unit: price }],
      }),
    ).toThrow();
  });

  it("rejects a malformed amount or a fractional bps", () => {
    const [pledge] = BORROW_LEND_SECTION.pledges;
    for (const bad of [{ amount: "1e6" }, { value_usdc: "-1" }, { target_ltv_bps: 1.5 }]) {
      expect(() =>
        BorrowLendOverviewSectionSchema.parse({
          ...BORROW_LEND_SECTION,
          pledges: [{ ...pledge, ...bad }],
        }),
      ).toThrow();
    }
  });

  it("rejects a section missing a required field", () => {
    const { borrow_capacity_usdc: _dropped, ...incomplete } = BORROW_LEND_SECTION;
    expect(() => BorrowLendOverviewSectionSchema.parse(incomplete)).toThrow();
  });
});

describe("AccountOverviewSchema borrow_lend_unavailable", () => {
  it("keeps the marker the server sets when the BL section could not be read", () => {
    const parsed = AccountOverviewSchema.parse({
      ...BASE_OVERVIEW,
      borrow_lend_unavailable: "Borrow/lend read timed out",
    });
    expect(parsed.borrow_lend_unavailable).toBe("Borrow/lend read timed out");
  });

  it("accepts null or absent for servers without the marker", () => {
    expect(
      AccountOverviewSchema.parse({ ...BASE_OVERVIEW, borrow_lend_unavailable: null })
        .borrow_lend_unavailable,
    ).toBeNull();
    expect(AccountOverviewSchema.parse(BASE_OVERVIEW).borrow_lend_unavailable).toBeUndefined();
  });
});

describe("AccountOverviewSchema borrow_lend isolation", () => {
  const malformedSections = {
    "a non-boolean rescue_enabled": { ...BORROW_LEND_SECTION, rescue_enabled: "yes" },
    "a malformed uintString": { ...BORROW_LEND_SECTION, debt_usdc: "-1.5" },
  };

  for (const [name, section] of Object.entries(malformedSections)) {
    it(`keeps the overview when the section has ${name}`, () => {
      const parsed = AccountOverviewSchema.parse({ ...BASE_OVERVIEW, borrow_lend: section });
      expect(parsed.borrow_lend).toBeNull();
      expect(parsed.borrow_lend_unavailable).toBeTruthy();
      expect(parsed.perp_equity_balance).toBe(BASE_OVERVIEW.perp_equity_balance);
    });

    it(`keeps the WS overview when the section has ${name}`, () => {
      const { volume: _volume, ...wsOverview } = BASE_OVERVIEW;
      const parsed = AccountOverviewWsMessageSchema.parse({
        account_overview: { ...wsOverview, borrow_lend: section },
      });
      expect(parsed.account_overview.borrow_lend).toBeNull();
      expect(parsed.account_overview.borrow_lend_unavailable).toBeTruthy();
    });
  }

  it("leaves a valid section untouched, with no unavailable marker", () => {
    const parsed = AccountOverviewSchema.parse({
      ...BASE_OVERVIEW,
      borrow_lend: BORROW_LEND_SECTION,
    });
    expect(parsed.borrow_lend).toEqual(BORROW_LEND_SECTION);
    expect(parsed.borrow_lend_unavailable).toBeUndefined();
  });

  it("preserves a server-supplied unavailable reason over the generic one", () => {
    const parsed = AccountOverviewSchema.parse({
      ...BASE_OVERVIEW,
      borrow_lend: { ...BORROW_LEND_SECTION, rescue_enabled: "yes" },
      borrow_lend_unavailable: "Borrow/lend read timed out",
    });
    expect(parsed.borrow_lend_unavailable).toBe("Borrow/lend read timed out");
  });

  it("still rejects an overview whose non-borrow/lend fields are malformed", () => {
    expect(() =>
      AccountOverviewSchema.parse({ ...BASE_OVERVIEW, perp_equity_balance: "x" }),
    ).toThrow();
  });
});

describe("AccountOverviewSchema borrow_lend isolation edge cases", () => {
  it("replaces an empty-string unavailable marker with the generic one", () => {
    const parsed = AccountOverviewSchema.parse({
      ...BASE_OVERVIEW,
      borrow_lend: { ...BORROW_LEND_SECTION, rescue_enabled: "yes" },
      borrow_lend_unavailable: "",
    });
    expect(parsed.borrow_lend).toBeNull();
    expect(parsed.borrow_lend_unavailable).toBe("Borrow/lend section failed to parse");
  });

  it("leaves an explicit undefined section untouched, with no marker", () => {
    const parsed = AccountOverviewSchema.parse({ ...BASE_OVERVIEW, borrow_lend: undefined });
    expect(parsed.borrow_lend).toBeUndefined();
    expect(parsed.borrow_lend_unavailable).toBeUndefined();
  });

  it("keeps a server marker on the WS overview and nulls the malformed section", () => {
    const { volume: _volume, ...wsOverview } = BASE_OVERVIEW;
    const parsed = AccountOverviewWsMessageSchema.parse({
      account_overview: {
        ...wsOverview,
        borrow_lend: { ...BORROW_LEND_SECTION, rescue_enabled: "yes" },
        borrow_lend_unavailable: "x",
      },
    });
    expect(parsed.account_overview.borrow_lend).toBeNull();
    expect(parsed.account_overview.borrow_lend_unavailable).toBe("x");
  });

  it("parses a null rescue_enabled through the HTTP isolation as true, with no marker", () => {
    const parsed = AccountOverviewSchema.parse({
      ...BASE_OVERVIEW,
      borrow_lend: { ...BORROW_LEND_SECTION, rescue_enabled: null },
    });
    expect(parsed.borrow_lend?.rescue_enabled).toBe(true);
    expect(parsed.borrow_lend_unavailable).toBeUndefined();
  });
});

describe("BorrowLendOverviewSectionSchema order reserve and withdrawable units", () => {
  const withReserve = (orderReserve: unknown, withdrawable: unknown) => ({
    ...BORROW_LEND_SECTION,
    order_reserve_usdc: orderReserve,
    pledges: [{ ...BORROW_LEND_SECTION.pledges[0], withdrawable_units: withdrawable }],
  });

  it("keeps the server's order reserve and per-pledge withdrawable units", () => {
    const parsed = BorrowLendOverviewSectionSchema.parse(withReserve("12", "1666666"));
    expect(parsed.order_reserve_usdc).toBe("12");
    expect(parsed.pledges[0]?.withdrawable_units).toBe("1666666");
  });

  it("accepts null when the account's valuation is unavailable", () => {
    const parsed = BorrowLendOverviewSectionSchema.parse(withReserve(null, null));
    expect(parsed.order_reserve_usdc).toBeNull();
    expect(parsed.pledges[0]?.withdrawable_units).toBeNull();
  });

  it("accepts a server that does not send them", () => {
    const parsed = BorrowLendOverviewSectionSchema.parse(BORROW_LEND_SECTION);
    expect(parsed.order_reserve_usdc).toBeUndefined();
    expect(parsed.pledges[0]?.withdrawable_units).toBeUndefined();
  });

  it.each(["-1", "1.5", ""])("rejects a malformed value %j", (bad) => {
    expect(() => BorrowLendOverviewSectionSchema.parse(withReserve(bad, "1"))).toThrow();
    expect(() => BorrowLendOverviewSectionSchema.parse(withReserve("1", bad))).toThrow();
  });
});

describe("BorrowLendOverviewSectionSchema rescue_enabled", () => {
  const section = {
    owner: "0xa",
    debt_usdc: "0",
    liquidatable: false,
    pledges: [],
    collateral_value_usdc: "0",
    max_weighted_collateral_usdc: "0",
    borrow_capacity_usdc: "0",
  };

  it.each([true, false])("keeps a recorded %s", (value) => {
    const parsed = BorrowLendOverviewSectionSchema.parse({ ...section, rescue_enabled: value });
    expect(parsed.rescue_enabled).toBe(value);
  });

  it("reads null from an older server as the chain default, true", () => {
    const parsed = BorrowLendOverviewSectionSchema.parse({ ...section, rescue_enabled: null });
    expect(parsed.rescue_enabled).toBe(true);
  });

  it.each([undefined, "yes"])("rejects a rescue_enabled of %s", (value) => {
    expect(() =>
      BorrowLendOverviewSectionSchema.parse({ ...section, rescue_enabled: value }),
    ).toThrow();
  });
});

describe("account overview snapshot contract", () => {
  it("serves the generated Rust response to both legacy and current HTTP/WS parsers", () => {
    const spec = JSON.parse(
      readFileSync(
        new URL("../../../../../../docs/api-reference/asyncapi.json", import.meta.url),
        "utf8",
      ),
    ) as {
      components: {
        messages: {
          AccountOverviewMessage: {
            examples: [{ payload: { account_overview: Record<string, unknown> } }];
          };
        };
      };
    };
    const message = spec.components.messages.AccountOverviewMessage.examples[0].payload;
    // The pre-migration schema requires flat history and has no normalization step.
    const legacy = AccountOverviewObjectSchema.omit({
      state_version: true,
      state_timestamp_ms: true,
      performance: true,
    });
    for (const parser of [legacy, AccountOverviewSchema]) {
      const parsed = parser.parse(message.account_overview);
      expect(parsed.volume).toBeNull();
      expect(parsed.pnl_90d).toBeNull();
      expect(parsed.perp_equity_balance).toBe(message.account_overview.perp_equity_balance);
    }
    expect(legacy.omit({ volume: true }).parse(message.account_overview).pnl_90d).toBeNull();
    expect(AccountOverviewWsMessageSchema.parse(message).account_overview.pnl_90d).toBeNull();
  });

  it("reads nested performance and keeps SDK compatibility aliases", () => {
    const parsed = AccountOverviewSchema.parse({
      ...BASE_OVERVIEW,
      state_version: 123,
      state_timestamp_ms: 456,
      performance: {
        as_of: {
          state_version: 123,
          historical_snapshot_unix_ms: 400,
          cash_flows_version: 123,
          volume_version: null,
        },
        volume: null,
        net_deposits: 100,
        all_time_return: 10,
        pnl_90d: 5,
        sharpe_ratio: null,
        max_drawdown: null,
        weekly_win_rate_12w: null,
        average_cash_position: null,
        average_leverage: null,
        cross_account_position: null,
        unavailable: null,
      },
    });
    expect(parsed.performance?.as_of.historical_snapshot_unix_ms).toBe(400);
    expect(parsed.all_time_return).toBe(10);
    expect(parsed.net_deposits).toBe(100);
    expect(parsed.state_version).toBe(123);
  });

  it("accepts a base-only wire response without historical fields", () => {
    const historicalFields = new Set([
      "volume",
      "all_time_return",
      "pnl_90d",
      "sharpe_ratio",
      "max_drawdown",
      "weekly_win_rate_12w",
      "average_cash_position",
    ]);
    const wire = {
      ...Object.fromEntries(
        Object.entries(BASE_OVERVIEW).filter(([key]) => !historicalFields.has(key)),
      ),
      state_version: 123,
      performance: null,
    };
    const parsed = AccountOverviewSchema.parse(wire);
    expect(parsed.performance).toBeNull();
    expect(parsed.all_time_return).toBeNull();
  });
});

it("isolates malformed history from the base overview", () => {
  const parsed = AccountOverviewSchema.parse({
    ...BASE_OVERVIEW,
    performance: { as_of: "invalid" },
    pnl_90d: 42,
    volume: 123,
  });
  expect(parsed.performance).toBeUndefined();
  expect(parsed.pnl_90d).toBe(42);
  expect(parsed.volume).toBe(123);
  expect(parsed.perp_equity_balance).toBe(BASE_OVERVIEW.perp_equity_balance);
});

describe("AccountOverviewSchema reserved_collateral", () => {
  it("keeps the reserved amount", () => {
    const parsed = AccountOverviewSchema.parse({ ...BASE_OVERVIEW, reserved_collateral: 400 });
    expect(parsed.reserved_collateral).toBe(400);
  });

  it("tolerates an older server that does not send it", () => {
    expect(AccountOverviewSchema.parse(BASE_OVERVIEW).reserved_collateral).toBeUndefined();
  });

  it("is inherited by the WS message", () => {
    const { volume: _volume, ...wsOverview } = BASE_OVERVIEW;
    const parsed = AccountOverviewWsMessageSchema.parse({
      account_overview: { ...wsOverview, reserved_collateral: 25 },
    });
    expect(parsed.account_overview.reserved_collateral).toBe(25);
  });
});

const APT_LONG = "0x000000000000000000000000000000000000000000000000000000000000000a";
const BTC = "0x0b0b819dcf8d9517ed14195a95adfae6a49bfdb49de33a532ca0aa7ee588e8e0";

describe("held_as_non_collateral", () => {
  it("parses the held asset list", () => {
    const parsed = BorrowLendOverviewSectionSchema.parse({
      ...BORROW_LEND_SECTION,
      held_as_non_collateral: [APT_LONG],
    });
    expect(parsed.held_as_non_collateral).toEqual([APT_LONG]);
  });

  it("keeps the section from a server that predates the field, as unknown", () => {
    const { held_as_non_collateral: _dropped, ...legacy } = BORROW_LEND_SECTION;
    const parsed = AccountOverviewSchema.parse({ ...BASE_OVERVIEW, borrow_lend: legacy });
    expect(parsed.borrow_lend_unavailable).toBeUndefined();
    expect(parsed.borrow_lend).toBeTruthy();
    expect(isHeldAsNonCollateral(parsed.borrow_lend, APT_LONG)).toBeUndefined();
  });

  it("rejects a non-array list", () => {
    expect(() =>
      BorrowLendOverviewSectionSchema.parse({
        ...BORROW_LEND_SECTION,
        held_as_non_collateral: "0xa",
      }),
    ).toThrow();
  });

  it("is unknown, not false, without a borrow/lend section", () => {
    expect(isHeldAsNonCollateral(undefined, APT_LONG)).toBeUndefined();
    expect(isHeldAsNonCollateral(null, APT_LONG)).toBeUndefined();
  });

  it("reads an unset flag as not held", () => {
    const section = BorrowLendOverviewSectionSchema.parse(BORROW_LEND_SECTION);
    expect(isHeldAsNonCollateral(section, APT_LONG)).toBe(false);
  });

  it("matches per asset, in either address form", () => {
    const section = BorrowLendOverviewSectionSchema.parse({
      ...BORROW_LEND_SECTION,
      held_as_non_collateral: [APT_LONG],
    });
    expect(isHeldAsNonCollateral(section, "0xa")).toBe(true);
    expect(isHeldAsNonCollateral(section, APT_LONG)).toBe(true);
    expect(isHeldAsNonCollateral(section, BTC)).toBe(false);
  });
});
