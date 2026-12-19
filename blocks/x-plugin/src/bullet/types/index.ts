import type { DeltaOp } from "@block-kit/x-json";

import { z } from "../../shared/modules/z";

export const BULLET_KEY = "bullet" as const;

export const DEFINE_BULLET_TYPE = {
  type: z.string(BULLET_KEY),
  delta: z.array<DeltaOp[]>([]),
};

export type BulletBlockDataType = z.infer<typeof DEFINE_BULLET_TYPE>;

declare module "@block-kit/x-json/dist/es/types/interface" {
  interface BlockModule {
    [BULLET_KEY]: BulletBlockDataType;
  }
}
