import type { DeltaOp } from "@block-kit/x-json";

import { z } from "../../shared/modules/z";

export const CODE_KEY = "code" as const;

export const DEFINE_CODE_TYPE = {
  type: z.string(CODE_KEY),
  language: z.string(),
  delta: z.array<DeltaOp[]>([]),
};

export type CodeBlockDataType = z.infer<typeof DEFINE_CODE_TYPE>;

declare module "@block-kit/x-json/dist/es/types/interface" {
  interface BlockModule {
    [CODE_KEY]: CodeBlockDataType;
  }
}
