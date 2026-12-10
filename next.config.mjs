import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Gives `next dev` local D1, R2, and rate-limit bindings from wrangler.jsonc.
initOpenNextCloudflareForDev();

/** @type {import('next').NextConfig} */
const nextConfig = {};

export default nextConfig;
