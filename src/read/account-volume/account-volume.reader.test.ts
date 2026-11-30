import { Aptos, Network } from "@aptos-labs/ts-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DecibelConfig, DecibelReaderDeps } from "../../constants";
import { DEFAULT_COMPAT_VERSION } from "../../release-config";
import { DecibelWsSubscription } from "../ws-subscription";
import { AccountVolumeReader } from "./account-volume.reader";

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

const RESPONSE = {
  account: "0x1",
  start_date: "2026-10-27",
  end_date: "2026-11-26",
  volume: "186900",
  maker_volume: "60000",
  taker_volume: "126900",
};

describe("AccountVolumeReader", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requests /api/v1/account_volume for an inclusive UTC date range and parses the response", async () => {
    const reader = new AccountVolumeReader(createMockDeps());
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(RESPONSE), { status: 200 }));

    const result = await reader.getByAddr({
      subAddr: "0x1",
      range: { startDate: "2026-10-27", endDate: "2026-11-26" },
    });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "https://api.testnet.example.com/api/v1/account_volume?account=0x1&start_date=2026-10-27&end_date=2026-11-26",
    );
    expect(result).toEqual(RESPONSE);
  });

  it("sends only the account when no range is given, leaving the window to the API", async () => {
    const reader = new AccountVolumeReader(createMockDeps());
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(RESPONSE), { status: 200 }));

    await reader.getByAddr({ subAddr: "0x1" });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "https://api.testnet.example.com/api/v1/account_volume?account=0x1",
    );
  });
});
