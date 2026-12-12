import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // 冷月玄观设计系统色
        bg: {
          0: "#EEF4F5",
          1: "#DFE9EB",
          2: "#C8D7DA",
          inv: "#071015",
        },
        tx: {
          0: "#102027",
          1: "#1B3038",
          2: "#405760",
          3: "#6E8389",
          inv: "#E7F3F4",
        },
        ac: {
          DEFAULT: "#2F7188",
          dim: "#174D63",
        },
        // 四化语义色
        lu:   "#2D7A4A",
        quan: "#1A56A8",
        ke:   "#8A7018",
        ji:   "#A83228",
      },
      fontFamily: {
        sans: ["var(--font)"],
        mono: ["var(--font-mono)"],
      },
      boxShadow: {
        xs: "0 1px 2px rgba(16,48,60,0.05)",
        sm: "0 2px 8px rgba(16,48,60,0.07), 0 1px 3px rgba(16,48,60,0.05)",
        md: "0 4px 20px rgba(16,48,60,0.09), 0 2px 6px rgba(16,48,60,0.06)",
        lg: "0 12px 40px rgba(16,48,60,0.12), 0 4px 12px rgba(16,48,60,0.07)",
      },
      borderRadius: {
        xs: "4px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "24px",
        pill: "999px",
      },
      animation: {
        "fade-up": "fadeUp 0.5s ease forwards",
        "fade-in": "fadeIn 0.4s ease forwards",
        "spin-slow": "spin 20s linear infinite",
      },
      keyframes: {
        fadeUp: {
          "0%":   { opacity: "0", transform: "translateY(20px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%":   { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
