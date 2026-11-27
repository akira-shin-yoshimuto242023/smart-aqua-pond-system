import Image from "next/image";

export default function BrandLogo({ size = 48, className = "", priority = false }) {
  return (
    <Image
      src="/images/smart-aqua-logo.jpg"
      alt="Smart Aqua Pond logo"
      width={size}
      height={size}
      priority={priority}
      className={`shrink-0 rounded-full bg-white object-cover p-0.5 shadow-md ring-2 ring-white/80 ${className}`}
    />
  );
}
