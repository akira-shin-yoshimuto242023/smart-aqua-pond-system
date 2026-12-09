/** @type {import('next').NextConfig} */
const nextConfig = {
  // Phones and other computers on the Wi-Fi open the dashboard at an address
  // such as http://192.168.1.40:3000, which Next.js treats as a different dev
  // origin. List the pond computer's addresses so those pages load their
  // scripts and hot reload instead of being blocked.
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "192.168.1.40",
    "192.168.1.2",
    "192.168.1.198",
    "192.168.98.1",
  ],
};

export default nextConfig;
