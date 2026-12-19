/* eslint-disable @typescript-eslint/no-namespace */
import { isNil } from "@block-kit/utils";
import type { P } from "@block-kit/utils/dist/es/types";

/**
 * 共享类型 Z
 * - 用于声明块类型定义, 并通过 `z.infer` 推导出数据类型
 * - 每个字段的值代表该字段的默认值, 同时参与类型推断
```js
const block = {
  constType: z.string<"ALIGN">("ALIGN"),
  optionalType: z.string(),
  nonOptionalType: z.string("-"),
  optionalWithDefault: z.string("-" as string | null),
};
type Module = z.infer<typeof block>;
```
 */
class Z {
  public static string<T = string>(defaultValue: T): T;
  public static string<T = string>(defaultValue?: T): T | null;
  public static string<T = string>(defaultValue?: T): T | null {
    return isNil(defaultValue) ? null : defaultValue;
  }

  public static number<T = number>(defaultValue: T): T;
  public static number<T = number>(defaultValue?: T): T | null;
  public static number<T = number>(defaultValue?: T): T | null {
    return isNil(defaultValue) ? null : defaultValue;
  }

  public static array<T extends P.Any[]>(defaultValue: T): T;
  public static array<T extends P.Any[]>(defaultValue?: T): T | null;
  public static array<T extends P.Any[]>(defaultValue?: T): T | null {
    return isNil(defaultValue) ? null : defaultValue;
  }
}

namespace Z {
  /** 根据类型定义推导字段类型: null 视为可选字段 */
  export type infer<T> = {
    [K in keyof T as null extends T[K] ? K : never]?: Exclude<T[K], null>;
  } & {
    [K in keyof T as null extends T[K] ? never : K]: T[K];
  };
}

export { Z as z };
