import z from "zod/v4";

import { addressesEqual } from "../../address";
import { BaseRequestArgs } from "../base-reader";
import { bps, decimals, rescueEnabled, uintString } from "../borrow-lend/borrow-lend.zod";

export interface AccountOverviewRequestArgs extends BaseRequestArgs {
  subAddr: string;
  volumeWindow?: VolumeWindow;
  includePerformance?: boolean;
}

export const VolumeWindow = {
  SevenDays: "7d",
  FourteenDays: "14d",
  ThirtyDays: "30d",
  NinetyDays: "90d",
} as const;

export type VolumeWindow = (typeof VolumeWindow)[keyof typeof VolumeWindow];

/** Secondary (non-USDC) collateral held in cross margin. */
export const SecondaryCollateralSchema = z.object({
  /** On-chain asset type address (e.g., DLP fungible asset address). */
  asset_type: z.string(),
  /** Raw balance normalized to human units (balance / 10^decimals). */
  amount: z.number(),
  /** USDC-equivalent value after applying the haircut. */
  value_in_usdc: z.number(),
  /** NAV per unit in USDC terms (oracle price / 10^collateral_decimals). */
  nav_per_unit: z.number(),
  /** Haircut applied to the oracle price for margin purposes (in basis points). */
  haircut_bps: z.number(),
  /** Maximum amount of this secondary asset that can be withdrawn without violating margin requirements. */
  withdrawable_amount: z.number(),
});

export type SecondaryCollateral = z.infer<typeof SecondaryCollateralSchema>;

/** A non-USDC asset held in the subaccount's spot inventory (typically APT). */
export const SpotPositionSchema = z.object({
  /** FA metadata address for the held asset. */
  asset_addr: z.string(),
  /** Human-readable symbol from the spot market (e.g., "APT"); empty when the asset isn't a base of any registered market. */
  asset_symbol: z.string(),
  /** Balance normalized to human units (raw_balance / 10^decimals). */
  amount: z.number(),
  /** amount x current mark price (mid-of-orderbook, last trade as fallback). */
  usd_value: z.number(),
  /**
   * Weighted-average cost of the units in this position that were actually BOUGHT, in USD.
   * 0 when the asset carries no on-book fills (e.g., FA transfer in).
   *
   * Covers `amount` only while the account holds no more than it bought; beyond that the
   * excess arrived at an unrecorded price, and the costed pool is shared with base escrowed
   * behind resting asks, so this is the PFS share of it.
   */
  entry_notional_usd: z.number(),
  /**
   * Unrealized PnL on the costed units only. Negative when mark < average cost.
   *
   * NOT `usd_value - entry_notional_usd`: `usd_value` marks every held unit while this
   * covers only the ones with a known cost. The two agree only for a fully-costed position.
   */
  unrealized_pnl_usd: z.number(),
});

/** An open spot order and the funds it reserves (USDC for bids, base asset for asks). */
export const SpotInFlightOrderSchema = z.object({
  market_addr: z.string(),
  order_id: z.string(),
  is_bid: z.boolean(),
  /** FA metadata address for the reserved asset (quote for bids, base for asks). */
  reserved_asset: z.string(),
  /** Reserved amount in human units. */
  reserved_amount: z.number(),
  /** USDC-equivalent value at current mark. */
  reserved_usd_value: z.number(),
});

/**
 * Aggregate spot trading metrics for the subaccount, summed across assets.
 * Fees are taker-attributed; realized PnL uses lifetime weighted-average cost basis.
 */
export const SpotMetricsSchema = z.object({
  /** Cumulative spot volume traded (both taker and maker sides), USD. */
  cumulative_volume_usd: z.number(),
  /** Cumulative fees paid on fills where this account was the taker, USD. */
  cumulative_taker_fees_usd: z.number(),
  /** Cumulative fees paid on fills where this account was the maker, USD. */
  cumulative_maker_fees_usd: z.number(),
  /**
   * Cumulative realized PnL from spot sells, USD, GROSS of fees (the two cumulative fee
   * fields above are its counterpart). Weighted-average basis, prorated to the share of
   * units sold that had a known cost.
   */
  cumulative_realized_pnl_usd: z.number(),
});

/**
 * Spot-tradable inventory for the subaccount: assets held in the PFS,
 * including USDC as a PnL-less position (see the Rust
 * `spot_overview_includes_pfs_usdc_as_pnlless_position` test);
 * `in_flight_orders` covers amounts locked in open spot orders.
 */
export const SpotOverviewSchema = z.object({
  positions: z.array(SpotPositionSchema),
  /** USDC-equivalent value of every position + reserved amounts in open spot orders. */
  total_usd: z.number(),
  in_flight_orders: z.array(SpotInFlightOrderSchema),
  /**
   * Unrealized PnL across PFS holdings AND base escrowed behind resting orders.
   * NOT the sum of `positions[].unrealized_pnl_usd`, which is PFS-only.
   * Absent against servers predating spot PnL support.
   */
  total_unrealized_pnl_usd: z.number().optional(), // TODO: Remove optional once back-end is deployed
  /** Absent when the subaccount has never traded spot. */
  metrics: SpotMetricsSchema.nullable().optional(),
});

export type SpotPosition = z.infer<typeof SpotPositionSchema>;
export type SpotInFlightOrder = z.infer<typeof SpotInFlightOrderSchema>;
export type SpotMetrics = z.infer<typeof SpotMetricsSchema>;
export type SpotOverview = z.infer<typeof SpotOverviewSchema>;

export const BorrowLendOverviewSectionSchema = z.object({
  owner: z.string(),
  rescue_enabled: rescueEnabled,
  /** Assets held as non-collateral (hold flag on); an unlisted asset pledges. Absent from servers that predate the field: read it through `isHeldAsNonCollateral`. */
  held_as_non_collateral: z.array(z.string()).optional(),
  debt_usdc: uintString,
  liquidatable: z.boolean(),
  pledges: z.array(
    z.object({
      asset: z.string(),
      decimals,
      amount: uintString,
      value_usdc: uintString,
      max_weighted_value_usdc: uintString,
      target_weighted_value_usdc: uintString,
      max_ltv_bps: bps,
      target_ltv_bps: bps,
      /** Null = unavailable (no market source, unknown mode, or no positive oracle price). "0" only when the source market is Delisting. */
      price_usdc_per_unit: uintString.nullable(),
      /** Upper bound, not a Max: the chain accrues interest and needs a fresh price first. Null when `order_reserve_usdc` is null. */
      withdrawable_units: uintString.nullable().optional(),
    }),
  ),
  collateral_value_usdc: uintString,
  max_weighted_collateral_usdc: uintString,
  borrow_capacity_usdc: uintString,
  /** Pending perp order margin the chain holds against pledges like debt. Null when the valuation is unavailable. */
  order_reserve_usdc: uintString.nullable().optional(),
});

export const AccountHistoricalPerformanceSchema = z.object({
  as_of: z.object({
    state_version: z.number().nullable(),
    historical_snapshot_unix_ms: z.number().nullable(),
    cash_flows_version: z.number().nullable(),
    volume_version: z.number().nullable(),
    volume_updated_at_unix_ms: z.number().nullable().optional(),
  }),
  volume: z.number().nullable(),
  net_deposits: z.number().nullable(),
  all_time_return: z.number().nullable(),
  pnl_90d: z.number().nullable(),
  sharpe_ratio: z.number().nullable(),
  max_drawdown: z.number().nullable(),
  weekly_win_rate_12w: z.number().nullable(),
  average_cash_position: z.number().nullable(),
  average_leverage: z.number().nullable(),
  cross_account_position: z.number().nullable(),
  unavailable: z.string().nullable(),
});

export const AccountOverviewObjectSchema = z.object({
  state_version: z.number().nullable().optional(),
  valuation_unavailable: z.string().nullable().optional(),
  state_timestamp_ms: z.number().nullable().optional(),
  performance: AccountHistoricalPerformanceSchema.nullable().optional(),
  perp_equity_balance: z.number(),
  perp_equity_haircutted: z.number().optional(),
  unrealized_pnl: z.number(),
  unrealized_funding_cost: z.number(),
  cross_margin_ratio: z.number(),
  maintenance_margin: z.number(),
  cross_account_leverage_ratio: z.number().nullable(),
  /** Compatibility aliases for consumers released before nested performance. */
  volume: z.number().nullable(),
  /** Net deposits (total deposits - total withdrawals) in USDC */
  net_deposits: z.number().nullable().optional(), // TODO: Remove optional once back-end is deployed
  all_time_return: z.number().nullable(),
  pnl_90d: z.number().nullable(),
  sharpe_ratio: z.number().nullable(),
  max_drawdown: z.number().nullable(),
  weekly_win_rate_12w: z.number().nullable(),
  average_cash_position: z.number().nullable(),
  average_leverage: z.number().nullable(),
  cross_account_position: z.number(),
  total_margin: z.number(),
  usdc_cross_withdrawable_balance: z.number(),
  usdc_isolated_withdrawable_balance: z.number(),
  /**
   * USDC held in the CROSS margin pool, before any withdrawable cap. Negative when underwater.
   *
   * Not derivable from `total_margin`: that is `cross + isolated + secondary`, so netting off
   * `secondary_collateral` still leaves isolated margin folded in, and isolated margin is locked
   * behind isolated positions. Anything sizing a cross-collateral move needs this field.
   */
  usdc_cross_balance: z.number().optional(), // TODO: Remove optional once back-end is deployed
  /**
   * Cross-margin deficit: 0 when healthy, negative when the account has a margin hole.
   * When negative, new deposits partially fill this deficit before becoming available to trade.
   */
  margin_deficit: z.number().optional(), // TODO: Remove optional once back-end is deployed
  realized_pnl: z.number().nullable(),
  liquidation_fees_paid: z.number().nullable(),
  liquidation_losses: z.number().nullable(),
  /** Non-trade fee income (vault/BLP accounts only). Protocol fee distributions not captured in realized_pnl. */
  fee_income: z.number().nullable().optional(), // TODO: Remove optional once back-end is deployed
  /**
   * Total USDC value of vault shares attributed to this subaccount (free shares
   * + pledged-as-collateral). For display only — DO NOT sum with
   * `perp_equity_balance`, since the pledged portion is already counted in
   * `perp_equity_balance` via `secondary_collateral`. Use `free_vault_equity`
   * (additive complement) for total-wealth calculations.
   * 0 when the subaccount holds no vault shares.
   */
  vault_equity: z.number().nullable().optional(), // TODO: Remove optional once back-end is deployed
  /**
   * USDC value of vault shares NOT currently pledged as DLP collateral on this
   * subaccount's perp account ("free" shares × NAV). Additive complement to
   * `perp_equity_balance`: `perp_equity_balance + free_vault_equity` gives
   * total subaccount wealth with no double-count of pledged DLP.
   * Equals 0 for users who pledge all their vault shares as collateral.
   * 0 when the subaccount holds no vault shares.
   */
  free_vault_equity: z.number().nullable().optional(), // TODO: Remove optional once back-end is deployed
  /** Secondary (non-USDC) collateral held in cross margin. NULL when none exists or oracle data is unavailable. */
  secondary_collateral: z.array(SecondaryCollateralSchema).nullable().optional(), // TODO: Remove optional once back-end is deployed,
  /**
   * Total cross-margin buying power across all collateral assets (USDC + secondary).
   * = max(0, raw_free_collateral − order_margin). Use this for "Available to Trade" display.
   */
  cross_available_to_trade: z.number().optional(), // TODO: Remove optional once back-end is deployed
  /**
   * `raw_free_collateral` net of `reserved_collateral` but before pending order margin,
   * negative in deficit. The chain holds order margin back only at placement, so a fill
   * borrows `IMR - cross_free_collateral`.
   */
  cross_free_collateral: z.number().optional(), // TODO: Remove optional once back-end is deployed
  /**
   * USDC reserved on the cross balance for queued withdrawals and pending vault redemptions.
   * Already deducted from free collateral, available to trade and USDC withdrawable.
   */
  reserved_collateral: z.number().optional(), // TODO: Remove optional once back-end is deployed
  /**
   * Spot inventory + open-order reservations + trading metrics for this
   * subaccount. NULL for wallet-only owners or when spot enrichment fails.
   */
  spot: SpotOverviewSchema.nullable().optional(), // TODO: Remove optional once back-end is deployed
  /** Additive borrow/lend collateral section: BL's own target/max LTV and
   * values, distinct from the perp haircut. Absent when borrow/lend reads are
   * disabled, the pool is not initialized, or the section is unavailable
   * (see `borrow_lend_unavailable`). */
  borrow_lend: BorrowLendOverviewSectionSchema.nullable().optional(),
  /** Reason the borrow/lend section could not be produced for this response
   * (read timeout, database error, unpriceable pledge). The other fields are
   * unaffected. */
  borrow_lend_unavailable: z.string().nullable().optional(),
});

const BORROW_LEND_PARSE_FAILURE = "Borrow/lend section failed to parse";

/**
 * The borrow/lend section is additive, so a malformed or lagging backend section must not fail
 * the whole overview: drop it and surface the standard unavailable marker instead.
 */
function isolateBorrowLendSection(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || !("borrow_lend" in raw)) return raw;
  const section = (raw as { borrow_lend?: unknown }).borrow_lend;
  if (section == null || BorrowLendOverviewSectionSchema.safeParse(section).success) return raw;
  const { borrow_lend_unavailable } = raw as { borrow_lend_unavailable?: unknown };
  return {
    ...raw,
    borrow_lend: null,
    borrow_lend_unavailable:
      typeof borrow_lend_unavailable === "string" && borrow_lend_unavailable
        ? borrow_lend_unavailable
        : BORROW_LEND_PARSE_FAILURE,
  };
}

function normalizeAccountOverview(raw: unknown): unknown {
  const isolated = isolateBorrowLendSection(raw);
  if (typeof isolated !== "object" || isolated === null || !("performance" in isolated))
    return isolated;
  const parsed = AccountHistoricalPerformanceSchema.nullable().safeParse(isolated.performance);
  if (!parsed.success) {
    // Without valid source metadata, treat flat aliases as legacy history.
    const legacy = { ...isolated, performance: undefined } as Partial<AccountOverview>;
    return { ...legacy, ...accountOverviewPerformanceAliases(legacy) };
  }
  return {
    ...isolated,
    performance: parsed.data,
    ...accountOverviewPerformanceAliases({ performance: parsed.data }),
  };
}

export function accountOverviewPerformanceAliases(overview: Partial<AccountOverview> | undefined) {
  const performance = overview?.performance === undefined ? overview : overview.performance;
  return {
    volume: performance?.volume ?? null,
    net_deposits: performance?.net_deposits ?? null,
    all_time_return: performance?.all_time_return ?? null,
    pnl_90d: performance?.pnl_90d ?? null,
    sharpe_ratio: performance?.sharpe_ratio ?? null,
    max_drawdown: performance?.max_drawdown ?? null,
    weekly_win_rate_12w: performance?.weekly_win_rate_12w ?? null,
    average_cash_position: performance?.average_cash_position ?? null,
  };
}

export const AccountOverviewSchema = z.preprocess(
  normalizeAccountOverview,
  AccountOverviewObjectSchema,
);

export const AccountOverviewWsMessageSchema = z.object({
  account_overview: z.preprocess(
    normalizeAccountOverview,
    AccountOverviewObjectSchema.omit({ volume: true }),
  ),
});

export type BorrowLendOverviewSection = z.infer<typeof BorrowLendOverviewSectionSchema>;

/**
 * Whether the account holds `asset` as non-collateral, so its spot proceeds in that asset stay
 * out of borrow/lend collateral. `undefined` when the flag state is unknown: no borrow/lend
 * section, or a server that predates the field.
 */
export function isHeldAsNonCollateral(
  section: BorrowLendOverviewSection | null | undefined,
  asset: string,
): boolean | undefined {
  const held = section?.held_as_non_collateral;
  if (held === undefined) return undefined;
  return held.some((heldAsset) => addressesEqual(heldAsset, asset));
}
export type AccountOverview = z.infer<typeof AccountOverviewSchema>;
export type AccountOverviewWsMessage = z.infer<typeof AccountOverviewWsMessageSchema>;
