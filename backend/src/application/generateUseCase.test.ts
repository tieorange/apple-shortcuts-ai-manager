import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GenerateShortcutUseCase } from "./useCases.js";
import { GenerationError } from "../domain/errors.js";
import type { AIPort } from "./interfaces.js";
import type { CatalogAction } from '../domain/models.js';

describe('GenerateShortcutUseCase', () => {
    let mockAIPort: AIPort;
    let useCase: GenerateShortcutUseCase;

    const dummyCatalog: CatalogAction[] = [
        {
            id: 'mock-catalog-1',
            identifier: 'is.workflow.actions.gettext',
            name: 'Text',
            category: 'Documents',
            parameters: [
                { key: 'text', label: 'Text', type: 'text', required: true }
            ]
        },
        {
            id: 'mock-catalog-2',
            identifier: 'is.workflow.actions.showresult',
            name: 'Show Result',
            category: 'Scripting',
            parameters: [
                { key: 'text', label: 'Text', type: 'text', required: true }
            ]
        }
    ];

    beforeEach(() => {
        mockAIPort = {
            generate: vi.fn(),
        };
        useCase = new GenerateShortcutUseCase(mockAIPort, dummyCatalog);
    });

    it('throws error on empty prompt', async () => {
        await expect(useCase.execute('')).rejects.toThrow('Prompt cannot be empty');
    });

    it('generates a valid workflow successfully on first try', async () => {
        vi.mocked(mockAIPort.generate).mockResolvedValue({
            workflow: {
                name: 'Say Hello',
                icon: { glyph: 0, color: 0 },
                actions: [
                    {
                        id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
                        actionIdentifier: 'is.workflow.actions.gettext',
                        parameters: { text: 'Hello Vitest!' }
                    },
                    {
                        id: '550e8400-e29b-41d4-a716-446655440000',
                        actionIdentifier: 'is.workflow.actions.showresult',
                        parameters: {
                            text: {
                                WFSerializationType: 'WFTextTokenAttachment',
                                Value: { Type: 'ActionOutput', OutputUUID: 'f47ac10b-58cc-4372-a567-0e02b2c3d479', OutputName: 'Text' }
                            }
                        }
                    }
                ]
            },
            warnings: []
        });

        const result = await useCase.execute('Say hello');

        expect(result.workflow.name).toBe('Say Hello');
        expect(result.workflow.actions).toHaveLength(2);
        expect(result.workflow.actions[0].id).toBeDefined();

        // Assert parameters were retained
        expect(result.workflow.actions[0].parameters.text).toBe('Hello Vitest!');

        // Assert MagicVariable dependencies exist and were mapped properly internally
        const magicVar = result.workflow.actions[1].parameters.text as any;
        expect(magicVar.WFSerializationType).toBe('WFTextTokenAttachment');
    });

    it('handles auto-correction for invalid catalog identifiers via retry', async () => {
        // First try returns an invalid action identifier
        vi.mocked(mockAIPort.generate).mockResolvedValueOnce({
            workflow: {
                name: 'Bad Typo',
                icon: { glyph: 0, color: 0 },
                actions: [
                    {
                        id: '123e4567-e89b-12d3-a456-426614174000',
                        actionIdentifier: 'is.workflow.something.fake',
                        parameters: {}
                    }
                ]
            },
            warnings: []
        });

        // Second try returns a valid action identifier
        vi.mocked(mockAIPort.generate).mockResolvedValueOnce({
            workflow: {
                name: 'Fixed Setup',
                icon: { glyph: 0, color: 0 },
                actions: [
                    {
                        id: '123e4567-e89b-12d3-a456-426614174000',
                        actionIdentifier: 'is.workflow.actions.gettext',
                        parameters: { text: 'Fixed' }
                    }
                ]
            },
            warnings: ["Recovered from validation errors"] // Simulate AI returning a warning on retry
        });

        const result = await useCase.execute('Test retry');

        // API should have been called twice due to the retry loop
        expect(mockAIPort.generate).toHaveBeenCalledTimes(2);

        // The second call stringifies the schema error and passes it as feedback
        const secondCallLogs = vi.mocked(mockAIPort.generate).mock.calls[1][2] as string; // index 2 is feedback parameter
        expect(secondCallLogs).toContain('Validation failed on previous attempt');
        expect(secondCallLogs).toContain('is.workflow.something.fake');

        expect(result.workflow.actions[0].actionIdentifier).toBe('is.workflow.actions.gettext');
        expect(result.warnings).toHaveLength(2); // One from the mock, one from the retry mechanism
        expect(result.warnings).toContain('Recovered from validation errors after 2 attempts');
    });

    it('fails after max retries if AI keeps hallucinating', async () => {
        vi.mocked(mockAIPort.generate).mockResolvedValue({
            workflow: {
                name: 'Stubborn AI',
                icon: { glyph: 0, color: 0 },
                actions: [
                    {
                        id: '123e4567-e89b-12d3-a456-426614174001',
                        actionIdentifier: 'is.workflow.fake',
                        parameters: {}
                    }
                ]
            },
            warnings: []
        });

        await expect(useCase.execute('Keep failing')).rejects.toThrow('Generation failed validation after 3 attempts');
        expect(mockAIPort.generate).toHaveBeenCalledTimes(3);
    });
});
