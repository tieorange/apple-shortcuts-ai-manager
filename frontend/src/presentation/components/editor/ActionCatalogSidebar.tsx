import { useState, useMemo } from "react";
import { Search } from "lucide-react";
import type { CatalogAction } from "@/domain/types";
import { getActionIcon, getCategoryColor } from "@/presentation/utils/actionIcons";
import { cn } from "@/presentation/utils/cn";
import { v4 as uuidv4 } from "uuid";

interface Props {
    catalog: CatalogAction[];
    onAddActionClick?: (action: CatalogAction) => void;
}

export function ActionCatalogSidebar({ catalog, onAddActionClick }: Props) {
    const [query, setQuery] = useState("");

    const grouped = useMemo(() => {
        const filtered = catalog.filter(
            (a) =>
                a.name.toLowerCase().includes(query.toLowerCase()) ||
                a.category.toLowerCase().includes(query.toLowerCase())
        );

        return filtered.reduce<Record<string, CatalogAction[]>>((acc, action) => {
            if (!acc[action.category]) acc[action.category] = [];
            acc[action.category].push(action);
            return acc;
        }, {});
    }, [catalog, query]);

    const handleDragStart = (
        e: React.DragEvent<HTMLDivElement>,
        action: CatalogAction
    ) => {
        const nodeData = {
            type: "action",
            catalogAction: action,
            // Pre-assign a UUID so it's ready when dropped on the canvas
            id: uuidv4(),
        };
        e.dataTransfer.setData("application/reactflow", JSON.stringify(nodeData));
        e.dataTransfer.effectAllowed = "move";
    };

    return (
        <aside className="flex h-full w-64 flex-col border-r border-zinc-800 bg-zinc-950">
            {/* Search */}
            <div className="p-3">
                <div className="flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2">
                    <Search size={13} className="shrink-0 text-zinc-500" />
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search actions…"
                        className="w-full bg-transparent text-[13px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                    />
                </div>
            </div>

            {/* Action groups */}
            <div className="flex-1 overflow-y-auto px-2 pb-4">
                {Object.entries(grouped).map(([category, actions]) => (
                    <div key={category} className="mb-3">
                        <p className="mb-1 px-1 text-[10px] font-semibold tracking-wider text-zinc-600">
                            {category}
                        </p>
                        {actions.map((action) => {
                            const Icon = getActionIcon(action.identifier);
                            const colorClass = getCategoryColor(action.category);
                            return (
                                <div
                                    key={action.id}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, action)}
                                    onClick={() => onAddActionClick?.(action)}
                                    className="group flex cursor-grab items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-zinc-800/70 active:cursor-grabbing"
                                >
                                    <span
                                        className={cn(
                                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs transition-transform group-hover:scale-110",
                                            colorClass
                                        )}
                                    >
                                        <Icon size={12} />
                                    </span>
                                    <span className="truncate text-[12px] text-zinc-300 group-hover:text-zinc-100">
                                        {action.name}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                ))}

                {Object.keys(grouped).length === 0 && (
                    <p className="mt-8 text-center text-[12px] text-zinc-600">
                        No actions match "{query}"
                    </p>
                )}
            </div>
        </aside>
    );
}
