export class UserInputError extends Error {
    readonly statusCode = 400;
    constructor(message: string) {
        super(message);
        this.name = "UserInputError";
    }
}

export class GenerationError extends Error {
    readonly statusCode = 502;
    readonly details?: unknown;
    constructor(message: string, details?: unknown) {
        super(message);
        this.name = "GenerationError";
        this.details = details;
    }
}

export class ValidationError extends Error {
    readonly statusCode = 422;
    readonly details?: unknown;
    constructor(message: string, details?: unknown) {
        super(message);
        this.name = "ValidationError";
        this.details = details;
    }
}

export class CompilationError extends Error {
    readonly statusCode = 500;
    constructor(message: string) {
        super(message);
        this.name = "CompilationError";
    }
}

export class SigningError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "SigningError";
    }
}
