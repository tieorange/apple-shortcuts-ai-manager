import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    useNodesState,
    useEdgesState,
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
import dagre from "dagre";

const NODE_TYPES = { action: ActionNode };

// Vertical spacing between auto-laid-out nodes
const NODE_HEIGHT = 90;

interface Props {
    catalog: CatalogAction[];
}

function EditorInner({ catalog }: Props) {
    const { workflow, addAction, removeAction } = useWorkflowStore();
    const { screenToFlowPosition, fitView } = useReactFlow();

    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
    const [showPreview, setShowPreview] = useState(false);

    // ---------------------------------------------------------------------------
    // Convert workflow actions → React Flow nodes & edges
    // ---------------------------------------------------------------------------
    const { initialNodes, initialEdges } = useMemo(() => {
        if (!workflow) return { initialNodes: [], initialEdges: [] };

        const nodes: Node<ActionNodeData>[] = workflow.actions.map((action) => {
            const catalogAction = catalog.find((c) => c.identifier === action.actionIdentifier);
            const nodeData: ActionNodeData = {
                actionIdentifier: action.actionIdentifier,
                actionName: catalogAction?.name ?? action.actionIdentifier.split(".").pop() ?? action.actionIdentifier,
                category: catalogAction?.category ?? "Unknown",
                parameters: action.parameters,
                catalogAction,
                isTargetConnected: false, // Calculated after edge generation
            };
            return {
                id: action.id,
                type: "action",
                position: { x: 0, y: 0 }, // Assigned by dagre below
                data: nodeData,
                deletable: true,
            } satisfies Node<ActionNodeData>;
        });

        const edges: Edge[] = [];

        // 1. Sequential execution edges
        if (workflow.actions.length > 1) {
            for (let i = 0; i < workflow.actions.length - 1; i++) {
                edges.push({
                    id: `e-${workflow.actions[i].id}-${workflow.actions[i + 1].id}`,
                    source: workflow.actions[i].id,
                    target: workflow.actions[i + 1].id,
                    style: { stroke: "#7c3aed", strokeWidth: 2 },
                    animated: false,
                });
            }
        }

        // 2. Data flow edges (Magic Variables)
        workflow.actions.forEach((targetAction) => {
            Object.values(targetAction.parameters).forEach((paramValue) => {
                const isMagicVarObj =
                    typeof paramValue === "object" &&
                    paramValue !== null &&
                    "WFSerializationType" in (paramValue as Record<string, unknown>);

                if (isMagicVarObj) {
                    const magic = paramValue as any;
                    const sourceId = magic.Value?.OutputUUID;
                    if (sourceId) {
                        edges.push({
                            id: `mv-${sourceId}-${targetAction.id}`,
                            source: sourceId,
                            target: targetAction.id,
                            style: { stroke: "#3b82f6", strokeWidth: 2, strokeDasharray: "5 5" },
                            animated: true,
                        });
                    }
                }
            });
        });

        // Update isTargetConnected for nodes
        nodes.forEach((node) => {
            node.data.isTargetConnected = edges.some(e => e.target === node.id);
        });

        // Generate DAG layout
        const dagreGraph = new dagre.graphlib.Graph();
        dagreGraph.setDefaultEdgeLabel(() => ({}));
        dagreGraph.setGraph({ rankdir: "TB", nodesep: 50, ranksep: 50 });

        nodes.forEach((node) => {
            dagreGraph.setNode(node.id, { width: 260, height: NODE_HEIGHT });
        });
        edges.forEach((edge) => {
            dagreGraph.setEdge(edge.source, edge.target);
        });

        dagre.layout(dagreGraph);

        nodes.forEach((node) => {
            const nodeWithPosition = dagreGraph.node(node.id);
            node.position = {
                x: nodeWithPosition.x - 260 / 2 + 320, // Center horizontally + offset
                y: nodeWithPosition.y - NODE_HEIGHT / 2 + 40, // Center vertically + top padding
            };
        });

        return { initialNodes: nodes, initialEdges: edges };
    }, [workflow, catalog]);

    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

    // Sync workflow changes (from inspector edits) back to node data
    useEffect(() => {
        if (!workflow) return;
        setNodes((prevNodes) =>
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
            setEdges((eds) =>
                addEdge(
                    {
                        ...params,
                        style: { stroke: "#7c3aed", strokeWidth: 2 },
                    },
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

        setNodes((nds) => [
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
    // Auto Layout
    // ---------------------------------------------------------------------------
    const handleAutoLayout = useCallback(() => {
        const dagreGraph = new dagre.graphlib.Graph();
        dagreGraph.setDefaultEdgeLabel(() => ({}));
        dagreGraph.setGraph({ rankdir: "TB", nodesep: 50, ranksep: 50 });

        nodes.forEach((node) => {
            dagreGraph.setNode(node.id, { width: 260, height: NODE_HEIGHT });
        });
        edges.forEach((edge) => {
            dagreGraph.setEdge(edge.source, edge.target);
        });

        dagre.layout(dagreGraph);

        setNodes((nds) =>
            nds.map((node) => {
                const nodeWithPosition = dagreGraph.node(node.id);
                return {
                    ...node,
                    position: {
                        x: nodeWithPosition.x - 260 / 2 + 320,
                        y: nodeWithPosition.y - NODE_HEIGHT / 2 + 40,
                    },
                };
            })
        );

        window.requestAnimationFrame(() => fitView({ padding: 0.3, duration: 400 }));
    }, [nodes, edges, setNodes, fitView]);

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

            setNodes((nds) => [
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
                onAutoLayout={handleAutoLayout}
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
