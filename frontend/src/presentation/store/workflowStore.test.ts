import { describe, it, expect, beforeEach } from 'vitest';
import { useWorkflowStore } from './workflowStore';
import type { Workflow } from '../../domain/types';

describe('useWorkflowStore', () => {
    beforeEach(() => {
        useWorkflowStore.setState((state) => ({
            ...state,
            workflow: { name: 'Untitled Workflow', icon: { glyph: 0, color: 0 }, actions: [] },
            isGenerating: false,
            isExporting: false,
        }));
        useWorkflowStore.temporal.getState().clear();
    });

    it('should initialize with a clean history state', () => {
        const history = useWorkflowStore.temporal.getState();
        expect(history.pastStates.length).toBe(0);
        expect(history.futureStates.length).toBe(0);
    });

    it('should track changes across the workflow object', () => {
        const newWorkflow: Workflow = {
            name: 'Renamed',
            icon: { glyph: 0, color: 0 },
            actions: []
        };

        // Make a tracked change
        useWorkflowStore.getState().setWorkflow(newWorkflow);

        const history = useWorkflowStore.temporal.getState();
        // Since limit: 50 is enabled, it should record the past state
        expect(history.pastStates.length).toBe(1);
    });

    it('should restore previous state upon undoing', () => {
        const store = useWorkflowStore.getState();
        const originalName = store.workflow?.name;

        // Perform an action
        store.setWorkflow({
            name: 'Updated Name',
            icon: { glyph: 0, color: 0 },
            actions: []
        });

        expect(useWorkflowStore.getState().workflow?.name).toBe('Updated Name');

        // Trigger undo
        useWorkflowStore.temporal.getState().undo();

        // Expect workflow reverted to start
        expect(useWorkflowStore.getState().workflow?.name).toBe(originalName);
        expect(useWorkflowStore.temporal.getState().futureStates.length).toBe(1);
    });

    it('should reapply next state upon redoing', () => {
        const store = useWorkflowStore.getState();

        store.setWorkflow({
            name: 'Redo Test',
            icon: { glyph: 0, color: 0 },
            actions: []
        });

        // Undo it
        useWorkflowStore.temporal.getState().undo();
        expect(useWorkflowStore.getState().workflow?.name).not.toBe('Redo Test');

        // Redo it
        useWorkflowStore.temporal.getState().redo();
        expect(useWorkflowStore.getState().workflow?.name).toBe('Redo Test');
    });

    it('should only partialize workflow changes into history', () => {
        const store = useWorkflowStore.getState();

        // This mutation is NOT tracked via partialize logic
        useWorkflowStore.setState({ isGenerating: true });
        expect(useWorkflowStore.temporal.getState().pastStates.length).toBe(0);

        // This mutation IS tracked
        store.setWorkflow({
            name: 'Tracked Name',
            icon: { glyph: 0, color: 0 },
            actions: []
        });

        expect(useWorkflowStore.temporal.getState().pastStates.length).toBe(1);

        useWorkflowStore.temporal.getState().undo();

        // The metadata like "isGenerating" should remain unchanged across workflow undoes
        expect(useWorkflowStore.getState().isGenerating).toBe(true);
        expect(useWorkflowStore.getState().workflow?.name).toBe('Untitled Workflow');
    });
});
