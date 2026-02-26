import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#F5F0E8",
        surface: "#FFFFFF",
        subtle: "#E8EDE5",
        foreground: "#1A1A1A",
        secondary: "#6B6560",
        accent: { DEFAULT: "#2D3B2D", hover: "#3D4F3D", muted: "#4A6741" },
        border: { DEFAULT: "#C5C0B6", subtle: "#DDD8CE" },
        destructive: "#9B3B3B",
        success: "#3B6B3B",
        warning: "#8B7B3B",
      },
      borderRadius: {
        input: "8px",
        card: "12px",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
