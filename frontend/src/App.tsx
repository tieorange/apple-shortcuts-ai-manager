import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HeroPage } from "@/presentation/pages/HeroPage";
import { Editor } from "@/presentation/components/editor/Editor";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import type { CatalogAction } from "@/domain/types";

import { apiClient } from "@/infrastructure/apiClient";

export default function App() {
    const workflow = useWorkflowStore((s) => s.workflow);
    const [catalog, setCatalog] = useState<CatalogAction[]>([]);

    useEffect(() => {
        apiClient.getCatalog().then(setCatalog).catch(() => setCatalog([]));
    }, []);

    return (
        <div className="h-screen overflow-hidden text-zinc-100 dark">
            <AnimatePresence mode="wait">
                {!workflow ? (
                    <motion.div
                        key="hero"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, scale: 0.98, filter: "blur(4px)" }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        className="h-full"
                    >
                        <HeroPage />
                    </motion.div>
                ) : (
                    <motion.div
                        key="editor"
                        initial={{ opacity: 0, scale: 1.01 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        className="h-full"
                    >
                        <Editor catalog={catalog} />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
