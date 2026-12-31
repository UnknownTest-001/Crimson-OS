import { describe, expect, it } from "vitest";
import { baseName, isTextPath, normalizePath, parentPath } from "./fs";
import { parseCommandLine, parseCsvRows, suggestCommand } from "./terminal";

describe("virtual filesystem paths", () => {
  it("normalizes relative paths and dot segments", () => {
    expect(normalizePath("../Pictures/./wallpaper.png", "/Documents/Notes")).toBe("/Documents/Pictures/wallpaper.png");
    expect(normalizePath("/Documents//Welcome.txt")).toBe("/Documents/Welcome.txt");
  });
  it("does not escape above the virtual root", () => {
    expect(normalizePath("../../../../etc/passwd", "/")).toBe("/etc/passwd");
  });
  it("resolves parent and basename consistently", () => {
    expect(parentPath("/Documents/Ideas.md")).toBe("/Documents");
    expect(baseName("/Documents/Ideas.md")).toBe("Ideas.md");
    expect(parentPath("/Documents")).toBe("/");
  });
  it("recognizes common text formats", () => {
    expect(isTextPath("/Documents/notes.md")).toBe(true);
    expect(isTextPath("/Pictures/landscape.png", "image/png")).toBe(false);
  });
});

describe("terminal command parsing", () => {
  it("keeps quoted arguments together", () => {
    expect(parseCommandLine('touch "My Notes.md"')).toEqual(["touch", "My Notes.md"]);
    expect(parseCommandLine("cat 'a file.txt'")).toEqual(["cat", "a file.txt"]);
  });
  it("rejects unclosed quotes", () => {
    expect(() => parseCommandLine('cat "unfinished')).toThrow("Unclosed quote");
  });
  it("suggests a likely command typo", () => {
    expect(suggestCommand("mkrdir")).toBe("mkdir");
    expect(suggestCommand("neofetc")).toBe("neofetch");
  });
});

describe("terminal data helpers", () => {
  it("parses quoted CSV cells and newlines", () => {
    expect(parseCsvRows('name,note\\nAda,"hello, world"\\nLin,"two ""quotes"""')).toEqual([
      ["name", "note"], ["Ada", "hello, world"], ["Lin", 'two "quotes"']
    ]);
  });
});
