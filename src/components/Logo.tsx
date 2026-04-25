import { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface LogoProps extends HTMLAttributes<HTMLDivElement> {
  iconOnly?: boolean;
}

export function Logo({ className, iconOnly = false, ...props }: LogoProps) {
  return (
    <div className={cn("flex items-center gap-2", className)} {...props}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-sm"
      >
        <rect width="32" height="32" rx="10" fill="url(#paint0_linear)" />
        <path
          d="M21 11.5C21 10.1193 19.8807 9 18.5 9H13.5C12.1193 9 11 10.1193 11 11.5C11 12.8807 12.1193 14 13.5 14H18.5C19.8807 14 21 15.1193 21 16.5V18.5C21 19.8807 19.8807 21 18.5 21H13.5C12.1193 21 11 19.8807 11 18.5"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="16" r="1.5" fill="white" className="opacity-80" />
        <defs>
          <linearGradient
            id="paint0_linear"
            x1="0"
            y1="0"
            x2="32"
            y2="32"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#2563eb" />
            <stop offset="1" stopColor="#4f46e5" />
          </linearGradient>
        </defs>
      </svg>
      {!iconOnly && (
        <span className="font-display font-bold text-xl tracking-tight text-foreground">
          Society<span className="text-primary">OS</span>
        </span>
      )}
    </div>
  );
}
