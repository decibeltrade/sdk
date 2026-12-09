import { AccountAddress, Aptos, AptosConfig, createObjectAddress } from "@aptos-labs/ts-sdk";
import { ErrorEvent } from "isomorphic-ws";

import {
  ChainFallbackInfo,
  DecibelConfig,
  DecibelReaderDeps,
  GAS_STATION_MAX_GAS_AMOUNT,
} from "../constants";
import { AccountOverviewReader } from "./account-overview/account-overview.reader";
import { AccountVolumeReader } from "./account-volume/account-volume.reader";
import { BorrowLendReader } from "./borrow-lend/borrow-lend.reader";
import { CampaignsReader } from "./campaigns/campaigns.reader";
import { CandlesticksReader } from "./candlesticks/candlesticks.reader";
import { DelegationsReader } from "./delegations/delegations.reader";
import { FundedFirstTradeReader } from "./funded-first-trade/funded-first-trade.reader";
import { GlobalPointsStatsReader } from "./global-points-stats/global-points-stats.reader";
import { LeaderboardReader } from "./leaderboard/leaderboard.reader";
import { MarketActivityReader } from "./market-activity/market-activity.reader";
import { MarketContextsReader } from "./market-contexts/market-contexts.reader";
import { MarketDepthReader } from "./market-depth/market-depth.reader";
import { MarketPricesReader } from "./market-prices/market-prices.reader";
import { MarketTradesReader } from "./market-trades/market-trades.reader";
import { MarketsReader } from "./markets/markets.reader";
import { PointsLeaderboardReader } from "./points-leaderboard/points-leaderboard.reader";
import { PortfolioChartReader } from "./portfolio-chart/portfolio-chart.reader";
import { ReferralsReader } from "./referrals/referrals.reader";
import { SpotAssetContextsReader } from "./spot-asset-contexts/spot-asset-contexts.reader";
import { StreaksReader } from "./streaks/streaks.reader";
import { TierReader } from "./tier/tier.reader";
import { TradingAmpsReader } from "./trading-amps/trading-amps.reader";
import { TradingPointsReader } from "./trading-points/trading-points.reader";
import { TrendingMarketsReader } from "./trending-markets/trending-markets.reader";
import { CrossedPosition } from "./types";
import { UserActiveTwapsReader } from "./user-active-twaps/user-active-twaps.reader";
import { UserBulkOrdersReader } from "./user-bulk-orders/user-bulk-orders.reader";
import { UserFeesReader } from "./user-fees/user-fees.reader";
import { UserFundHistoryReader } from "./user-fund-history/user-fund-history.reader";
import { UserFundingHistoryReader } from "./user-funding-history/user-funding-history.reader";
import { UserNotificationsReader } from "./user-notifications/user-notifications.reader";
import { UserOpenOrdersReader } from "./user-open-orders/user-open-orders.reader";
import { UserOrderHistoryReader } from "./user-order-history/user-order-history.reader";
import { UserOrdersReader } from "./user-orders/user-orders.reader";
import { UserPositionsReader } from "./user-positions/user-positions.reader";
import { UserSubaccountsReader } from "./user-subaccounts/user-subaccounts.reader";
import { UserTradeHistoryReader } from "./user-trade-history/user-trade-history.reader";
import { UserTwapHistoryReader } from "./user-twap-history/user-twap-history.reader";
import { VaultsReader } from "./vaults/vaults.reader";
import { WithdrawQueueReader } from "./withdraw-queue/withdraw-queue.reader";
import { DecibelWsSubscription } from "./ws-subscription";

export * from "./action-utils";
export { SOFT_BURN_WARN_RATIO } from "./funded-first-trade/funded-first-trade.eligibility";
export type {
  CampaignConfig,
  CampaignLocksResponse,
  Eligibility,
  FftBlockerCode,
  GetActiveTrialArgs,
  GetCampaignLocksArgs,
  GetEligibilityArgs,
  GetTrialHistoryArgs,
  LockDto,
  LockStatus,
  ProtectedTrialsResponse,
  ProtectedTrialUpdate,
  SettleReason,
  TradeSide,
  TrialDto,
  TrialHistoryPage,
  TrialPriorStatus,
  TrialStatus,
} from "./funded-first-trade/funded-first-trade.types";
export {
  CampaignLocksResponseSchema,
  LockDtoSchema,
  LockStatusSchema,
  ProtectedTrialsResponseSchema,
  ProtectedTrialUpdateSchema,
  SettleReasonSchema,
  TradeSideSchema,
  TrialDtoSchema,
  TrialPriorStatusSchema,
  TrialStatusSchema,
} from "./funded-first-trade/funded-first-trade.types";
export * from "./rwa-insights/rwa-insights.types";
export * from "./types";
export * from "./user-fees/user-fees.types";
export * from "./user-positions/market-settings";
export type {
  KnownWithdrawCancelReason,
  PendingWithdrawRequest,
  WithdrawCancelReason,
  WithdrawQueueEntry,
  WithdrawQueueRequestArgs,
  WithdrawQueueResponse,
  WithdrawQueueStatus,
  WithdrawQueueUpdate,
} from "./withdraw-queue/withdraw-queue.types";
export {
  isKnownCancelReason,
  mergeWithdrawQueueEntries,
} from "./withdraw-queue/withdraw-queue.types";

interface Cache {
  usdcDecimals?: number;
}

/** On-chain fungible-asset metadata, via the `0x1::fungible_asset` view functions. */
export interface FungibleAssetMetadata {
  name: string;
  symbol: string;
  decimals: number;
}

/** Base/quote fungible-asset addresses of a spot market (escrow views). */
export interface SpotMarketAssets {
  baseAssetAddr: string;
  quoteAssetAddr: string;
}

export class DecibelReadDex {
  readonly cache: Cache;
  readonly deps: DecibelReaderDeps;
  readonly accountOverview: AccountOverviewReader;
  readonly accountVolume: AccountVolumeReader;
  readonly borrowLend: BorrowLendReader;
  readonly campaigns: CampaignsReader;
  readonly markets: MarketsReader;
  readonly marketActivity: MarketActivityReader;
  readonly marketContexts: MarketContextsReader;
  readonly marketDepth: MarketDepthReader;
  readonly marketPrices: MarketPricesReader;
  readonly spotAssetContexts: SpotAssetContextsReader;
  readonly marketTrades: MarketTradesReader;
  readonly userFundHistory: UserFundHistoryReader;
  readonly userFundingHistory: UserFundingHistoryReader;
  readonly userTradeHistory: UserTradeHistoryReader;
  readonly candlesticks: CandlesticksReader;
  readonly userSubaccounts: UserSubaccountsReader;
  readonly userPositions: UserPositionsReader;
  readonly userOrderHistory: UserOrderHistoryReader;
  readonly userOrders: UserOrdersReader;
  readonly userOpenOrders: UserOpenOrdersReader;
  readonly userBulkOrders: UserBulkOrdersReader;
  readonly userActiveTwaps: UserActiveTwapsReader;
  readonly userTwapHistory: UserTwapHistoryReader;
  readonly portfolioChart: PortfolioChartReader;
  readonly leaderboard: LeaderboardReader;
  readonly pointsLeaderboard: PointsLeaderboardReader;
  readonly vaults: VaultsReader;
  readonly delegations: DelegationsReader;
  readonly userNotifications: UserNotificationsReader;
  readonly tradingPoints: TradingPointsReader;
  readonly streaks: StreaksReader;
  readonly tradingAmps: TradingAmpsReader;
  readonly tier: TierReader;
  readonly globalPointsStats: GlobalPointsStatsReader;
  readonly referrals: ReferralsReader;
  readonly withdrawQueue: WithdrawQueueReader;
  readonly fundedFirstTrade: FundedFirstTradeReader;
  readonly userFees: UserFeesReader;
  readonly trendingMarkets: TrendingMarketsReader;

  constructor(
    readonly config: DecibelConfig,
    opts?: {
      nodeApiKey?: string;
      onWsError?: (error: ErrorEvent) => void;
      /** Fired (once per method per instance) when a reader falls back to chain views. */
      onChainFallback?: (info: ChainFallbackInfo) => void;
    },
  ) {
    const aptosConfig = new AptosConfig({
      network: config.network,
      fullnode: config.fullnodeUrl,
      clientConfig: config.additionalHeaders
        ? { HEADERS: config.additionalHeaders }
        : { API_KEY: opts?.nodeApiKey },
      // Cap wallet-signed fee-payer transactions built via readDexSdk.deps.aptos
      // at the gas station's ceiling; see GAS_STATION_MAX_GAS_AMOUNT.
      transactionGenerationConfig: {
        defaultMaxGasAmount: GAS_STATION_MAX_GAS_AMOUNT,
      },
    });

    this.deps = {
      aptos: new Aptos(aptosConfig),
      ws: new DecibelWsSubscription(config, opts?.nodeApiKey, opts?.onWsError),
      config: this.config,
      apiKey: config.additionalHeaders ? undefined : opts?.nodeApiKey,
      onChainFallback: opts?.onChainFallback,
    };

    this.cache = {};
    this.accountOverview = new AccountOverviewReader(this.deps);
    this.accountVolume = new AccountVolumeReader(this.deps);
    this.borrowLend = new BorrowLendReader(this.deps);
    this.campaigns = new CampaignsReader(this.deps);
    this.markets = new MarketsReader(this.deps);
    this.marketActivity = new MarketActivityReader(this.deps);
    this.marketContexts = new MarketContextsReader(this.deps);
    this.marketDepth = new MarketDepthReader(this.deps);
    this.marketPrices = new MarketPricesReader(this.deps);
    this.spotAssetContexts = new SpotAssetContextsReader(this.deps);
    this.marketTrades = new MarketTradesReader(this.deps);
    this.userPositions = new UserPositionsReader(this.deps);
    this.userOrderHistory = new UserOrderHistoryReader(this.deps);
    this.userOrders = new UserOrdersReader(this.deps);
    this.userSubaccounts = new UserSubaccountsReader(this.deps);
    this.userOpenOrders = new UserOpenOrdersReader(this.deps);
    this.userBulkOrders = new UserBulkOrdersReader(this.deps);
    this.userFundHistory = new UserFundHistoryReader(this.deps);
    this.userFundingHistory = new UserFundingHistoryReader(this.deps);
    this.userTradeHistory = new UserTradeHistoryReader(this.deps);
    this.userActiveTwaps = new UserActiveTwapsReader(this.deps);
    this.userTwapHistory = new UserTwapHistoryReader(this.deps);
    this.candlesticks = new CandlesticksReader(this.deps);
    this.portfolioChart = new PortfolioChartReader(this.deps);
    this.leaderboard = new LeaderboardReader(this.deps);
    this.pointsLeaderboard = new PointsLeaderboardReader(this.deps);
    this.vaults = new VaultsReader(this.deps);
    this.delegations = new DelegationsReader(this.deps);
    this.userNotifications = new UserNotificationsReader(this.deps);
    this.tradingPoints = new TradingPointsReader(this.deps);
    this.streaks = new StreaksReader(this.deps);
    this.tradingAmps = new TradingAmpsReader(this.deps);
    this.tier = new TierReader(this.deps);
    this.globalPointsStats = new GlobalPointsStatsReader(this.deps);
    this.referrals = new ReferralsReader(this.deps);
    this.withdrawQueue = new WithdrawQueueReader(this.deps);
    this.fundedFirstTrade = new FundedFirstTradeReader(this.deps);
    this.userFees = new UserFeesReader(this.deps);
    this.trendingMarkets = new TrendingMarketsReader(this.deps);
  }

  /** See {@link DecibelWsSubscription.onReconnect}. Returns an unregister fn. */
  onWsReconnect(listener: () => void): () => void {
    return this.deps.ws.onReconnect(listener);
  }

  /** See {@link DecibelWsSubscription.onDisconnect}. Returns an unregister fn. */
  onWsDisconnect(listener: () => void): () => void {
    return this.deps.ws.onDisconnect(listener);
  }

  async globalPerpEngineState() {
    try {
      // Attempt to get the global perp engine state resource
      // eslint-disable-next-line @typescript-eslint/no-unsafe-return, custom/no-get-account-resource
      return await this.deps.aptos.getAccountResource({
        accountAddress: this.config.deployment.package,
        resourceType: `${this.config.deployment.package}::perp_engine::Global`,
      });
    } catch {
      return false;
    }
  }

  async collateralBalanceDecimals() {
    const decimals = await this.deps.aptos.view<[string]>({
      payload: {
        function: `${this.config.deployment.package}::perp_engine::collateral_balance_decimals`,
        typeArguments: [],
        functionArguments: [],
      },
    });
    return Number(decimals[0]);
  }

  async usdcDecimals() {
    if (this.cache.usdcDecimals) {
      return this.cache.usdcDecimals;
    }
    const decimals = await this.deps.aptos.view<[string]>({
      payload: {
        function: `0x1::fungible_asset::decimals`,
        typeArguments: ["0x1::fungible_asset::Metadata"],
        functionArguments: [this.config.deployment.usdc],
      },
    });
    this.cache.usdcDecimals = Number(decimals[0]);
    return this.cache.usdcDecimals;
  }

  async usdcBalance(addr: string | AccountAddress) {
    const usdcDecimals = await this.usdcDecimals();
    return Number(await this.usdcBalanceBaseUnits(addr)) / 10 ** usdcDecimals;
  }

  /** Raw base-unit balance as an exact integer string; use this where a float would lose precision. */
  async usdcBalanceBaseUnits(addr: string | AccountAddress) {
    const balance = await this.deps.aptos.view<[string]>({
      payload: {
        function: `0x1::primary_fungible_store::balance`,
        typeArguments: ["0x1::fungible_asset::Metadata"],
        functionArguments: [addr, this.config.deployment.usdc],
      },
    });
    return String(balance[0]);
  }

  /**
   * Get the number of restricted mints remaining for the day.
   * Global value. Not specific to an account.
   *
   * @remarks This method is temporary and only for use in testnet. The mints_remaining
   * view function is a testnet-only feature and should be removed before mainnet deployment.
   */
  async mintsRemaining(): Promise<number> {
    const result = await this.deps.aptos.view<[string]>({
      payload: {
        function: `${this.config.deployment.package}::usdc::mints_remaining`,
        typeArguments: [],
        functionArguments: [],
      },
    });
    return Number(result[0]);
  }

  /**
   * Get the available restricted mint amount for an account (account limit).
   * Returns the amount in chain units (raw u64).
   *
   * @remarks This method is temporary and only for use in testnet. The available_restricted_mint_for
   * view function is a testnet-only feature and should be removed before mainnet deployment.
   */
  async availableRestrictedMintFor(addr: string | AccountAddress): Promise<number> {
    const result = await this.deps.aptos.view<[string]>({
      payload: {
        function: `${this.config.deployment.package}::usdc::available_restricted_mint_for`,
        typeArguments: [],
        functionArguments: [addr],
      },
    });
    return Number(result[0]);
  }

  /**
   * Get the timestamp when the global restricted mint limits for NEW accounts reset (in seconds).
   *
   * @remarks This method is temporary and only for use in testnet. The restricted_mint_daily_reset_timestamp
   * view function is a testnet-only feature and should be removed before mainnet deployment.
   */
  async getTriggerResetMintTs(): Promise<number> {
    const result = await this.deps.aptos.view<[string]>({
      payload: {
        function: `${this.config.deployment.package}::usdc::restricted_mint_daily_reset_timestamp`,
        typeArguments: [],
        functionArguments: [],
      },
    });
    return Number(result[0]);
  }

  /**
   * Get the timestamp when the account-specific restricted mint limits reset (in seconds).
   *
   * @remarks This method is temporary and only for use in testnet. The restricted_mint_daily_reset_timestamp_for
   * view function is a testnet-only feature and should be removed before mainnet deployment.
   */
  async getAccountTriggerResetMintTs(addr: string | AccountAddress): Promise<number> {
    const result = await this.deps.aptos.view<[string]>({
      payload: {
        function: `${this.config.deployment.package}::usdc::restricted_mint_daily_reset_timestamp_for`,
        typeArguments: [],
        functionArguments: [addr],
      },
    });
    return Number(result[0]);
  }

  async tokenBalance(
    addr: string | AccountAddress,
    tokenAddr: string | AccountAddress,
    tokenDecimals: number,
  ) {
    const balance = await this.deps.aptos.view<[string]>({
      payload: {
        function: `0x1::primary_fungible_store::balance`,
        typeArguments: ["0x1::fungible_asset::Metadata"],
        functionArguments: [addr, tokenAddr],
      },
    });
    return Number(balance[0]) / 10 ** tokenDecimals;
  }

  /**
   * Resolve a spot market's base and quote fungible-asset addresses from the
   * on-chain escrow views. The `/markets` endpoint doesn't expose these, and
   * they're needed to query wallet (PFS) balances for spot order sizing.
   */
  async spotMarketAssets(marketAddr: string | AccountAddress): Promise<SpotMarketAssets> {
    const view = (fn: "base_asset_metadata" | "quote_asset_metadata") =>
      this.deps.aptos.view<[{ inner: string }]>({
        payload: {
          function: `${this.config.deployment.package}::spot_market_escrow::${fn}`,
          typeArguments: [],
          functionArguments: [marketAddr],
        },
      });
    const [[base], [quote]] = await Promise.all([
      view("base_asset_metadata"),
      view("quote_asset_metadata"),
    ]);
    return { baseAssetAddr: base.inner, quoteAssetAddr: quote.inner };
  }

  /**
   * Read on-chain fungible-asset metadata — name, symbol, and decimals for
   * any fungible-asset address (e.g. entries in
   * `account_overview.secondary_collateral`).
   */
  async fungibleAssetMetadata(assetAddr: string | AccountAddress): Promise<FungibleAssetMetadata> {
    const view = <T>(fn: "name" | "symbol" | "decimals") =>
      this.deps.aptos.view<[T]>({
        payload: {
          function: `0x1::fungible_asset::${fn}`,
          typeArguments: ["0x1::fungible_asset::Metadata"],
          functionArguments: [assetAddr],
        },
      });
    const [[name], [symbol], [decimals]] = await Promise.all([
      view<string>("name"),
      view<string>("symbol"),
      view<number>("decimals"),
    ]);
    return { name, symbol, decimals: Number(decimals) };
  }

  /**
   * Get the balance of the account
   * @returns The balance of the account
   */
  async accountBalance(addr: AccountAddress) {
    const balance = await this.deps.aptos.view<[number]>({
      payload: {
        function: `${this.config.deployment.package}::perp_engine::get_cross_total_collateral_value`,
        typeArguments: [],
        functionArguments: [addr],
      },
    });
    return balance[0];
  }

  /**
   * Get the size of the position for an account
   * @param addr The address of the account to get the position size for
   * @param marketAddr The name of the market to get the position size for
   * @returns The size of the position for the account
   */
  async positionSize(addr: AccountAddress, marketAddr: string) {
    return await this.deps.aptos.view<[number]>({
      payload: {
        function: `${this.config.deployment.package}::perp_engine::get_position_size`,
        typeArguments: [],
        functionArguments: [addr, marketAddr],
      },
    });
  }

  /**
   * Get the crossed position for an account
   * @param addr The address of the account to get the crossed position for
   * @returns The crossed position for the account
   */
  async getCrossedPosition(addr: AccountAddress) {
    const seed = new TextEncoder().encode("perp_position");
    const crossedPositionAddr = createObjectAddress(addr, seed);
    try {
      // TODO: Fix lint error
      // eslint-disable-next-line custom/no-get-account-resource
      const crossedPosition = await this.deps.aptos.getAccountResource<CrossedPosition>({
        accountAddress: crossedPositionAddr,
        resourceType: `${this.config.deployment.package}::perp_positions::CrossedPosition`,
      });
      return CrossedPosition.parse(crossedPosition);
    } catch {
      return null;
    }
  }
}
