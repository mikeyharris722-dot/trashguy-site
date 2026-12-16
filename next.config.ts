import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{protocol:'https',hostname:'trashguy.me',pathname:'/slot-artwork/**'}],
  },
};

export default nextConfig;
