import { BaseReader } from "../base-reader";
import { GlobalPointsStatsRequestArgs, GlobalPointsStatsSchema } from "./global-points-stats.types";

export class GlobalPointsStatsReader extends BaseReader {
  /** @deprecated Internal-only: returns 403 for external API keys. */
  async get({ fetchOptions }: GlobalPointsStatsRequestArgs = {}) {
    const response = await this.getRequest({
      schema: GlobalPointsStatsSchema,
      url: `${this.deps.config.tradingHttpUrl}/api/v1/points/global`,
      options: fetchOptions,
    });

    return response.data;
  }
}
