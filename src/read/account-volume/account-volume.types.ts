import { z } from "zod/v4";

import { BaseRequestArgs } from "../base-reader";

export interface AccountVolumeRequestArgs extends BaseRequestArgs {
  subAddr: string;
  range?: { startDate: string; endDate: string };
}

export const AccountVolumeSchema = z.object({
  account: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  volume: z.string(),
  maker_volume: z.string(),
  taker_volume: z.string(),
});

export type AccountVolume = z.infer<typeof AccountVolumeSchema>;
