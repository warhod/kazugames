import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: {
    outputFileTracingRoot: path.join(__dirname, '../../'),
    serverComponentsExternalPackages: ['cheerio', 'undici'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.dekudeals.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.dekudeals.com',
      },
      {
        protocol: 'https',
        hostname: 'images.igdb.com',
      },
    ],
  },
};

export default nextConfig;
