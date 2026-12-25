import type { NextConfig } from "next";
import path from "node:path";

export default { outputFileTracingRoot: path.resolve(".") } satisfies NextConfig;
