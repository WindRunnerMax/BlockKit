import type { F, O } from "@block-kit/utils/dist/es/types";
import type { DeltaOp } from "@block-kit/x-json";

import { z } from "../../shared/modules/z";

export const ORDERED_KEY = "ordered" as const;

export const DEFINE_ORDERED_TYPE = {
  type: z.string(ORDERED_KEY),
  /**
   * 列表项的起始序号
   * - 值为 -1 表示 auto
   * - 值为 >=1 表示从指定序号开始
   */
  start: z.number(-1),
  delta: z.array<DeltaOp[]>([]),
};

export type OrderBlockDataType = z.infer<typeof DEFINE_ORDERED_TYPE>;

declare module "@block-kit/x-json/dist/es/types/interface" {
  interface BlockModule {
    [ORDERED_KEY]: OrderBlockDataType;
  }
}

export type XOrderedStore = O.Map<{
  start: number;
  update: F.Plain;
}>;
