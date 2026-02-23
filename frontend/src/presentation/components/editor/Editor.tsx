import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    addEdge,
    ReactFlowProvider,
    useReactFlow,
    BackgroundVariant,
    SelectionMode,
    type Connection,
    type Edge,
    type Node,
    type OnConnect,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import type { CatalogAction } from "@/domain/types";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import { ActionNode, type ActionNodeData } from "./ActionNode";
import { ActionCatalogSidebar } from "./ActionCatalogSidebar";
import { ParameterInspector } from "./ParameterInspector";
import { EditorHeader } from "./EditorHeader";
import { PreviewModal } from "./PreviewModal";
import { v4 as uuidv4 } from "uuid";
import { useEditorLayout } from "./useEditorLayout";

const NODE_TYPES = { action: ActionNode };

interface Props {
    catalog: CatalogAction[];
}

function EditorInner({ catalog }: Props) {
    const { workflow, addAction, removeAction } = useWorkflowStore();
    const { screenToFlowPosition } = useReactFlow();

    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
    const [showPreview, setShowPreview] = useState(false);

    const {
        nodes,
        edges,
        setNodes,
        setEdges,
        onNodesChange,
        onEdgesChange,
        performAutoLayout,
    } = useEditorLayout(workflow, catalog);

    // Sync workflow changes (from inspector edits) back to node data
    useEffect(() => {
        if (!workflow) return;
        setNodes((prevNodes: Node<ActionNodeData>[]) =>
            prevNodes.map((node) => {
                const action = workflow.actions.find((a) => a.id === node.id);
                if (!action) return node;
                const prevData = node.data as unknown as ActionNodeData;
                return {
                    ...node,
                    data: {
                        ...prevData,
                        parameters: action.parameters,
                    } satisfies ActionNodeData,
                };
            })
        );
    }, [workflow, setNodes]);

    const onConnect: OnConnect = useCallback(
        (params: Connection) => {
            setEdges((eds: Edge[]) =>
                addEdge(
                    {
                        ...params,
                        animated: false,
                        style: { stroke: "#7c3aed", strokeWidth: 2 },
                    } as Edge,
                    eds
                )
            );
        },
        [setEdges]
    );

    // ---------------------------------------------------------------------------
    // Click-to-add from sidebar
    // ---------------------------------------------------------------------------
    const handleAddActionClick = useCallback((catalogAction: CatalogAction) => {
        // Offset so nodes cascade instead of perfectly overlapping
        const currentLength = useWorkflowStore.getState().workflow?.actions.length || 0;
        const offset = currentLength * 20 % 200;
        const position = screenToFlowPosition({
            x: window.innerWidth / 2 + offset,
            y: window.innerHeight / 2 + offset
        });

        const newAction = {
            id: uuidv4(),
            actionIdentifier: catalogAction.identifier,
            parameters: Object.fromEntries(
                catalogAction.parameters
                    .filter((p) => p.defaultValue !== undefined)
                    .map((p) => [p.key, p.defaultValue as string])
            ),
        };

        addAction(newAction);

        const nodeData: ActionNodeData = {
            actionIdentifier: catalogAction.identifier,
            actionName: catalogAction.name,
            category: catalogAction.category,
            parameters: newAction.parameters,
            catalogAction,
            isTargetConnected: false,
        };

        setNodes((nds: Node<ActionNodeData>[]) => [
            ...nds,
            {
                id: newAction.id,
                type: "action",
                position: { x: position.x - 130, y: position.y - 45 }, // Offset by half node width/height roughly
                data: nodeData,
                deletable: true,
            } satisfies Node<ActionNodeData>,
        ]);
    }, [screenToFlowPosition, addAction, setNodes]);

    // ---------------------------------------------------------------------------
    // Drag-and-drop from sidebar
    // ---------------------------------------------------------------------------
    const onDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
    }, []);

    const onDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData("application/reactflow");
            if (!raw) return;

            const { catalogAction, id: preAssignedId } = JSON.parse(raw) as {
                catalogAction: CatalogAction;
                id: string;
            };
            const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });

            const newAction = {
                id: preAssignedId ?? uuidv4(),
                actionIdentifier: catalogAction.identifier,
                parameters: Object.fromEntries(
                    catalogAction.parameters
                        .filter((p) => p.defaultValue !== undefined)
                        .map((p) => [p.key, p.defaultValue as string])
                ),
            };

            addAction(newAction);

            const nodeData: ActionNodeData = {
                actionIdentifier: catalogAction.identifier,
                actionName: catalogAction.name,
                category: catalogAction.category,
                parameters: newAction.parameters,
                catalogAction,
                isTargetConnected: false,
            };

            setNodes((nds: Node<ActionNodeData>[]) => [
                ...nds,
                {
                    id: newAction.id,
                    type: "action",
                    position,
                    data: nodeData,
                    deletable: true,
                } satisfies Node<ActionNodeData>,
            ]);
        },
        [screenToFlowPosition, addAction, setNodes]
    );

    // ---------------------------------------------------------------------------
    // Node deletion
    // ---------------------------------------------------------------------------
    const onNodesDelete = useCallback(
        (deleted: Node<ActionNodeData>[]) => {
            deleted.forEach((node) => removeAction(node.id));
        },
        [removeAction]
    );

    // ---------------------------------------------------------------------------
    // Selected action (for parameter inspector)
    // ---------------------------------------------------------------------------
    const selectedAction = useMemo(() => {
        if (!selectedNodeId || !workflow) return null;
        return workflow.actions.find((a) => a.id === selectedNodeId) ?? null;
    }, [selectedNodeId, workflow]);

    return (
        <div className="flex h-full flex-col bg-zinc-950">
            <EditorHeader
                onAutoLayout={performAutoLayout}
                onTogglePreview={() => setShowPreview(true)}
            />

            <div className="flex flex-1 overflow-hidden">
                <ActionCatalogSidebar catalog={catalog} onAddActionClick={handleAddActionClick} />

                {/* React Flow Canvas */}
                <div className="flex-1" onDragOver={onDragOver} onDrop={onDrop}>
                    <ReactFlow
                        nodes={nodes}
                        edges={edges}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        onConnect={onConnect}
                        onNodesDelete={onNodesDelete}
                        onSelectionChange={({ nodes }) => setSelectedNodeId(nodes[0]?.id ?? null)}
                        nodeTypes={NODE_TYPES}
                        fitView
                        fitViewOptions={{ padding: 0.3 }}
                        deleteKeyCode={["Backspace", "Delete"]}
                        selectionMode={SelectionMode.Partial}
                        proOptions={{ hideAttribution: true }}
                        className="bg-zinc-950"
                    >
                        <Background
                            variant={BackgroundVariant.Dots}
                            gap={20}
                            size={1}
                            color="#27272a"
                        />
                        <Controls
                            className="!border-zinc-700 !bg-zinc-900 !shadow-lg"
                            showInteractive={false}
                        />
                        <MiniMap
                            nodeColor="#7c3aed"
                            maskColor="rgba(9, 9, 11, 0.75)"
                            className="!border-zinc-700 !bg-zinc-900"
                        />
                    </ReactFlow>
                </div>

                <ParameterInspector
                    selectedAction={selectedAction}
                    catalogActions={catalog}
                    onClose={() => setSelectedNodeId(null)}
                />
            </div>

            {showPreview && (
                <PreviewModal
                    catalog={catalog}
                    onClose={() => setShowPreview(false)}
                />
            )}
        </div>
    );
}

/** Wrap with ReactFlowProvider so hooks like useReactFlow() work. */
export function Editor({ catalog }: Props) {
    return (
        <ReactFlowProvider>
            <EditorInner catalog={catalog} />
        </ReactFlowProvider>
    );
}
