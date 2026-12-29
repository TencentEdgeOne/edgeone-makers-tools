export default {
  async redirects() { return [{ source: '/old/:id', destination: '/new/:id', permanent: true }]; },
  async rewrites() { return [{ source: '/proxy/:path*', destination: '/api/:path*' }]; },
};
