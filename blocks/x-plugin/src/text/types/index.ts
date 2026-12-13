import type { DeltaOp } from "@block-kit/x-json";

import { st } from "../../shared/modules/shared-types";

export const TEXT_KEY = "text";

export const DEFINE_TEXT_TYPE = {
  type: st.string(TEXT_KEY),
  delta: st.array<DeltaOp[]>([]),
};

export type TextBlockDataType = st.infer<typeof DEFINE_TEXT_TYPE>;

export type TextXPluginOptions = {
  filterXSS?: (link: string) => string;
};
