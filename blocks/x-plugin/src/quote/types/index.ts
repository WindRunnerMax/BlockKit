import { z } from "../../shared/modules/z";

export const QUOTE_KEY = "quote" as const;

export const DEFINE_QUOTE_TYPE = {
  type: z.string(QUOTE_KEY),
};

export type QuoteBlockDataType = z.infer<typeof DEFINE_QUOTE_TYPE>;

declare module "@block-kit/x-json/dist/es/types/interface" {
  interface BlockModule {
    [QUOTE_KEY]: QuoteBlockDataType;
  }
}
