import { measureSize } from "../src/size";

describe("measureSize", () => {
    test("returns zero for empty text", () => {
        expect(measureSize("")).toEqual({ charCount: 0, estimatedTokens: 0 });
    });

    test("estimates ASCII text at 3.5 characters per token", () => {
        expect(measureSize("a".repeat(35))).toEqual({ charCount: 35, estimatedTokens: 10 });
    });

    test("estimates Japanese text at 1.1 tokens per character", () => {
        expect(measureSize("あ".repeat(5))).toEqual({ charCount: 5, estimatedTokens: 6 });
    });

    test("counts a surrogate pair as one character", () => {
        expect(measureSize("😀").charCount).toBe(1);
    });
});
