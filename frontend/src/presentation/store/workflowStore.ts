import { create } from "zustand";
import { persist } from "zustand/middleware";
import { temporal } from "zundo";
import type { Workflow, Action, ParameterValue } from "../../domain/types";
import { apiClient } from "../../infrastructure/apiClient";
import { WorkflowService } from "../../application/workflowService";

const service = new WorkflowService(apiClient, apiClient);

interface WorkflowStore {
    // State
    workflow: Workflow | null;
    isGenerating: boolean;
    isExporting: boolean;
    warnings: string[];
    error: string | null;
    exportWarning: string | null;

    // Workflow mutations
    setWorkflow: (w: Workflow) => void;
    updateWorkflowName: (name: string) => void;
    updateAction: (id: string, parameters: Record<string, ParameterValue>) => void;
    addAction: (action: Action) => void;
    removeAction: (id: string) => void;
    reorderActions: (actions: Action[]) => void;
    reset: () => void;
    clearWorkspace: () => void;
    clearError: () => void;

    // Async operations
    generate: (prompt: string) => Promise<void>;
    exportShortcut: () => Promise<void>;
}

export const useWorkflowStore = create<WorkflowStore>()(
    temporal(
        persist(
            (set, get) => ({
                // -----------------------------------------------------------------------
                // Initial state
                // -----------------------------------------------------------------------
                workflow: null,
                isGenerating: false,
                isExporting: false,
                warnings: [],
                error: null,
                exportWarning: null,

                // -----------------------------------------------------------------------
                // Synchronous mutations
                // -----------------------------------------------------------------------
                setWorkflow: (w) => set({ workflow: w, warnings: [], error: null }),

                updateWorkflowName: (name) =>
                    set((state) =>
                        state.workflow ? { workflow: { ...state.workflow, name } } : {}
                    ),

                updateAction: (id, parameters) =>
                    set((state) => {
                        if (!state.workflow) return {};
                        const actions = state.workflow.actions.map((a) =>
                            a.id === id ? { ...a, parameters } : a
                        );
                        return { workflow: { ...state.workflow, actions } };
                    }),

                addAction: (action) =>
                    set((state) => {
                        if (!state.workflow) return {};
                        return {
                            workflow: {
                                ...state.workflow,
                                actions: [...state.workflow.actions, action],
                            },
                        };
                    }),

                removeAction: (id) =>
                    set((state) => {
                        if (!state.workflow) return {};
                        return {
                            workflow: {
                                ...state.workflow,
                                actions: state.workflow.actions.filter((a) => a.id !== id),
                            },
                        };
                    }),

                reorderActions: (actions) =>
                    set((state) =>
                        state.workflow ? { workflow: { ...state.workflow, actions } } : {}
                    ),

                reset: () =>
                    set({
                        workflow: null,
                        warnings: [],
                        error: null,
                        exportWarning: null,
                    }),

                clearWorkspace: () =>
                    set((state) =>
                        state.workflow ? { workflow: { ...state.workflow, actions: [] } } : {}
                    ),

                clearError: () => set({ error: null }),

                // -----------------------------------------------------------------------
                // Async: Generate shortcut from prompt
                // -----------------------------------------------------------------------
                generate: async (prompt) => {
                    set({ isGenerating: true, error: null, warnings: [] });
                    try {
                        const { workflow, warnings } = await service.generate(prompt);
                        set({ workflow, warnings, isGenerating: false });
                    } catch (err) {
                        set({
                            error: err instanceof Error ? err.message : "Generation failed.",
                            isGenerating: false,
                        });
                    }
                },

                // -----------------------------------------------------------------------
                // Async: Export shortcut to .shortcut file download
                // -----------------------------------------------------------------------
                exportShortcut: async () => {
                    const { workflow } = get();
                    if (!workflow) return;

                    set({ isExporting: true, exportWarning: null, error: null });
                    try {
                        const result = await service.export(workflow);

                        if (result.warning) {
                            set({ exportWarning: result.warning });
                        }

                        // Trigger browser download
                        const url = URL.createObjectURL(result.blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = result.filename;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        URL.revokeObjectURL(url);
                    } catch (err) {
                        set({
                            error: err instanceof Error ? err.message : "Export failed.",
                        });
                    } finally {
                        set({ isExporting: false });
                    }
                },
            }),
            {
                name: "shortcutforge-workflow",
                partialize: (state) => ({ workflow: state.workflow }),
            }
        ),
        {
            // zundo config: only track changes to the `workflow` object itself
            partialize: (state) => ({ workflow: state.workflow }),
            equality: (pastState, currentState) => Object.is(pastState.workflow, currentState.workflow),
            limit: 50,
        }
    )
);
