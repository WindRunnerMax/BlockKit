import type { DeltaOp } from "@block-kit/x-json";

import { z } from "../../shared/modules/z";

export const TEXT_KEY = "text" as const;

export const DEFINE_TEXT_TYPE = {
  type: z.string(TEXT_KEY),
  delta: z.array<DeltaOp[]>([]),
};

export type TextBlockDataType = z.infer<typeof DEFINE_TEXT_TYPE>;

export type TextXPluginOptions = {
  filterXSS?: (link: string) => string;
};
