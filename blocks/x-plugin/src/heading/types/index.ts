import type { DeltaOp } from "@block-kit/x-json";

import { z } from "../../shared/modules/z";

export const HEADING_KEY = "heading" as const;

export const DEFINE_HEADING_TYPE = {
  type: z.string(HEADING_KEY),
  delta: z.array<DeltaOp[]>([]),
  level: z.string("h1"),
};

export type HeadingBlockDataType = z.infer<typeof DEFINE_HEADING_TYPE>;

declare module "@block-kit/x-json/dist/es/types/interface" {
  interface BlockModule {
    [HEADING_KEY]: HeadingBlockDataType;
  }
}
