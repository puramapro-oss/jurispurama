import { describe, it, expect } from "vitest";
import { formatDate } from "./utils";

describe("formatDate", () => {
  it("should format a valid Date object", () => {
    const date = new Date("2024-03-15");
    const result = formatDate(date);
    expect(result).toBe("15 mars 2024");
  });

  it("should format a valid date string", () => {
    const result = formatDate("2024-03-15");
    expect(result).toBe("15 mars 2024");
  });

  it('should return "Date invalide" for invalid date string', () => {
    const result = formatDate("invalid-date");
    expect(result).toBe("Date invalide");
  });

  it('should return "Date invalide" for empty string', () => {
    const result = formatDate("");
    expect(result).toBe("Date invalide");
  });

  it('should return "Date invalide" for null (coerced epoch bug)', () => {
    const result = formatDate(null as unknown as string);
    expect(result).toBe("Date invalide");
  });

  it('should return "Date invalide" for undefined', () => {
    const result = formatDate(undefined as unknown as string);
    expect(result).toBe("Date invalide");
  });
});
