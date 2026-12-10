import { Aptos, Network } from "@aptos-labs/ts-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DecibelConfig, DecibelReaderDeps } from "../../constants";
import { DEFAULT_COMPAT_VERSION } from "../../release-config";
import { DecibelWsSubscription } from "../ws-subscription";
import { UserTradeHistoryReader } from "./user-trade-history.reader";

function createMockDeps(): DecibelReaderDeps {
  const mockConfig: DecibelConfig = {
    network: Network.TESTNET,
    fullnodeUrl: "https://testnet.aptoslabs.com/v1",
    tradingHttpUrl: "https://api.testnet.example.com",
    tradingWsUrl: "wss://ws.testnet.example.com",
    deployment: {
      package: "0x0000000000000000000000000000000000000000000000000000000000000123",
      predepositPackage: "0x0000000000000000000000000000000000000000000000000000000000000456",
      campaignPackage: "0x0000000000000000000000000000000000000000000000000000000000004e110",
      usdc: "0x0000000000000000000000000000000000000000000000000000000000000789",
      testc: "0x0000000000000000000000000000000000000000000000000000000000000abc",
      perpEngineGlobal: "0x0000000000000000000000000000000000000000000000000000000000000def",
      dlpVault: "0x0000000000000000000000000000000000000000000000000000000000000ghi",
      dlpShare: "0x0000000000000000000000000000000000000000000000000000000000000jkl",
    },
    compatVersion: DEFAULT_COMPAT_VERSION,
  };

  return {
    aptos: {} as unknown as Aptos,
    ws: {} as unknown as DecibelWsSubscription,
    config: mockConfig,
    apiKey: "test-api-key",
  };
}

const EMPTY_PAGE = { items: [] };

describe("UserTradeHistoryReader", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function requestedUrl(args: Parameters<UserTradeHistoryReader["getByAddr"]>[0]) {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(EMPTY_PAGE), { status: 200 }));
    await new UserTradeHistoryReader(createMockDeps()).getByAddr(args);
    return fetchSpy.mock.calls[0]?.[0];
  }

  it("asks the server for closes only when the caller does", async () => {
    expect(await requestedUrl({ subAddr: "0x1", closesOnly: true })).toBe(
      "https://api.testnet.example.com/api/v1/trade_history?account=0x1&limit=10&offset=0&asset_type=perp&closes_only=true",
    );
  });

  it("asks the server for one order's fills when the caller names the order", async () => {
    expect(await requestedUrl({ subAddr: "0x1", market: "0xbtc", orderId: "42" })).toBe(
      "https://api.testnet.example.com/api/v1/trade_history?account=0x1&limit=10&offset=0&market=0xbtc&order_id=42&asset_type=perp",
    );
  });

  it("sends no closes_only param by default", async () => {
    expect(await requestedUrl({ subAddr: "0x1" })).toBe(
      "https://api.testnet.example.com/api/v1/trade_history?account=0x1&limit=10&offset=0&asset_type=perp",
    );
  });
});
