import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Loader2, ChevronRight, Zap, Terminal } from "lucide-react";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import { cn } from "@/presentation/utils/cn";

const EXAMPLE_PROMPTS = [
    "Check if battery is below 20% and text my wife",
    "Download the latest podcast episode",
    "Create a morning routine alarm",
    "Set a timer for 5 minutes and notify me when done",
    "Get my current location and send it to a contact",
];

export function HeroPage() {
    const [prompt, setPrompt] = useState("");
    const { generate, isGenerating, error, clearError } = useWorkflowStore();
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const handleGenerate = async () => {
        if (!prompt.trim() || isGenerating) return;
        clearError();
        await generate(prompt);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            void handleGenerate();
        }
    };

    const handleChipClick = (chip: string) => {
        setPrompt(chip);
        textareaRef.current?.focus();
    };

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-hero-gradient px-4 py-20">
            {/* Glow orbs */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute left-1/2 top-0 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-600/20 blur-[120px]" />
                <div className="absolute right-1/4 top-1/3 h-64 w-64 rounded-full bg-blue-600/10 blur-[80px]" />
            </div>

            <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="relative z-10 w-full max-w-2xl"
            >
                {/* Badge */}
                <div className="mb-6 flex justify-center">
                    <div className="flex items-center gap-2 rounded-full border border-brand-700/50 bg-brand-900/30 px-4 py-1.5 text-[12px] font-medium text-brand-300 backdrop-blur-sm">
                        <Zap size={11} className="fill-brand-400 text-brand-400" />
                        AI-powered Apple Shortcuts Generator
                    </div>
                </div>

                {/* Heading */}
                <h1 className="mb-3 text-center text-5xl font-bold tracking-tight text-white">
                    Build Shortcuts{" "}
                    <span className="bg-gradient-to-r from-brand-300 to-blue-400 bg-clip-text text-transparent">
                        at the speed of thought
                    </span>
                </h1>
                <p className="mb-10 text-center text-[16px] text-zinc-400">
                    Describe what you want in plain English. ShortcutForge generates a
                    ready-to-import <code className="font-mono text-zinc-300">.shortcut</code> file in seconds.
                </p>

                {/* Prompt box */}
                <div className="relative rounded-2xl border border-zinc-700/60 bg-zinc-900/70 shadow-2xl backdrop-blur-xl ring-1 ring-white/5">
                    <textarea
                        ref={textareaRef}
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={handleKeyDown}
                        rows={4}
                        maxLength={2000}
                        placeholder="e.g. When I arrive home, turn on my smart lights and play my chill playlist…"
                        className={cn(
                            "w-full resize-none rounded-t-2xl bg-transparent px-5 pt-5 pb-3",
                            "text-[15px] leading-relaxed text-zinc-100 placeholder:text-zinc-600",
                            "focus:outline-none"
                        )}
                    />

                    {/* Bottom bar */}
                    <div className="flex items-center justify-between border-t border-zinc-800 px-4 py-3">
                        <span className="text-[11px] text-zinc-600">
                            {prompt.length}/2000 · ⌘↵ to generate
                        </span>
                        <button
                            onClick={handleGenerate}
                            disabled={!prompt.trim() || isGenerating}
                            className={cn(
                                "flex items-center gap-2 rounded-xl px-5 py-2 text-[13px] font-semibold transition-all duration-150",
                                prompt.trim() && !isGenerating
                                    ? "bg-brand-600 text-white hover:bg-brand-500 active:scale-95 shadow-lg shadow-brand-600/25"
                                    : "cursor-not-allowed bg-zinc-800 text-zinc-600"
                            )}
                        >
                            {isGenerating ? (
                                <>
                                    <Loader2 size={14} className="animate-spin" />
                                    Generating…
                                </>
                            ) : (
                                <>
                                    <Sparkles size={14} />
                                    Generate
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Error */}
                <AnimatePresence>
                    {error && (
                        <motion.div
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="mt-3 rounded-xl border border-red-800/50 bg-red-900/20 px-4 py-3 text-[13px] text-red-300"
                        >
                            {error}
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Example chips */}
                <div className="mt-6">
                    <p className="mb-3 text-center text-[11px] uppercase tracking-wider text-zinc-600">
                        Try an example
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                        {EXAMPLE_PROMPTS.map((chip) => (
                            <button
                                key={chip}
                                onClick={() => handleChipClick(chip)}
                                className="group flex items-center gap-1.5 rounded-full border border-zinc-700/70 bg-zinc-900/60 px-3 py-1.5 text-[12px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
                            >
                                <ChevronRight
                                    size={11}
                                    className="shrink-0 text-zinc-600 transition-colors group-hover:text-brand-400"
                                />
                                {chip}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Powered by */}
                <div className="mt-10 flex items-center justify-center gap-2 text-[11px] text-zinc-700">
                    <Terminal size={11} />
                    Powered by Claude 3.5 Sonnet · Exports signed .shortcut files for macOS &amp; iOS
                </div>
            </motion.div>
        </div>
    );
}
