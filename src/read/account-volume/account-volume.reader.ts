import { BaseReader } from "../base-reader";
import { AccountVolumeRequestArgs, AccountVolumeSchema } from "./account-volume.types";

export class AccountVolumeReader extends BaseReader {
  async getByAddr({ subAddr, range, fetchOptions }: AccountVolumeRequestArgs) {
    const queryParams = new URLSearchParams({ account: subAddr });
    if (range) {
      queryParams.set("start_date", range.startDate);
      queryParams.set("end_date", range.endDate);
    }

    const response = await this.getRequest({
      schema: AccountVolumeSchema,
      url: `${this.deps.config.tradingHttpUrl}/api/v1/account_volume`,
      queryParams,
      options: fetchOptions,
    });

    return response.data;
  }
}
