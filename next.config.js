/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Vercel runs the Next.js handlers without our standalone Socket.IO server.
  env: { NEXT_PUBLIC_FILM_POLL: process.env.VERCEL === '1' ? '1' : '0' },
}

module.exports = nextConfig





