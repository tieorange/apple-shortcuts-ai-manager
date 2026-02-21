import type { Config } from "tailwindcss";

export default {
    content: ["./index.html", "./src/**/*.{ts,tsx}"],
    darkMode: "class",
    theme: {
        extend: {
            fontFamily: {
                sans: ["Inter", "system-ui", "sans-serif"],
                mono: ["JetBrains Mono", "monospace"],
            },
            colors: {
                brand: {
                    50: "hsl(262, 100%, 97%)",
                    100: "hsl(262, 90%, 92%)",
                    300: "hsl(262, 80%, 72%)",
                    500: "hsl(262, 70%, 55%)",
                    600: "hsl(262, 65%, 45%)",
                    700: "hsl(262, 60%, 38%)",
                    900: "hsl(262, 50%, 20%)",
                },
            },
            backgroundImage: {
                "hero-gradient":
                    "radial-gradient(ellipse at 50% 0%, hsl(262 60% 25% / 0.6) 0%, transparent 65%), linear-gradient(to bottom, hsl(222 47% 6%), hsl(222 39% 9%))",
            },
            animation: {
                "fade-in": "fadeIn 0.4s ease-out",
                shimmer: "shimmer 2s infinite linear",
            },
            keyframes: {
                fadeIn: {
                    "0%": { opacity: "0", transform: "translateY(8px)" },
                    "100%": { opacity: "1", transform: "translateY(0)" },
                },
                shimmer: {
                    "0%": { backgroundPosition: "-200% 0" },
                    "100%": { backgroundPosition: "200% 0" },
                },
            },
        },
    },
    plugins: [],
} satisfies Config;
