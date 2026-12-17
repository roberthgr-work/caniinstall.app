import type { NextConfig } from "next";
import path from "node:path";

// La app vive dentro de otro repositorio: fijamos su propia carpeta como raíz.
const root = path.resolve(__dirname);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root },
  outputFileTracingRoot: root,
};

export default nextConfig;
