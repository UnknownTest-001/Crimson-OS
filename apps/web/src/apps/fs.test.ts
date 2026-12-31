import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { baseName, getFileSystem, isTextPath, normalizePath, parentPath, VirtualFileSystem } from "./fs";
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
    expect(parseCsvRows('name,note\nAda,"hello, world"\nLin,"two ""quotes"""')).toEqual([
      ["name", "note"], ["Ada", "hello, world"], ["Lin", 'two "quotes"']
    ]);
  });
});

describe("shared virtual filesystem", () => {
  it("seeds folders and shares created and edited documents", async () => {
    const fs = new VirtualFileSystem();
    await fs.init();
    expect((await fs.list("/")).map(entry => entry.name)).toContain("Documents");
    expect(await fs.readText("/Documents/Welcome.txt")).toContain("Welcome to Crimson OS");

    await fs.createFolder("/Documents", "Workspace");
    await fs.createTextFile("/Documents/Workspace", "notes.md", "first draft");
    expect(await fs.readText("/Documents/Workspace/notes.md")).toBe("first draft");

    await fs.writeText("/Documents/Workspace/notes.md", "second draft");
    expect(await fs.readText("/Documents/Workspace/notes.md")).toBe("second draft");
    const versions = await fs.versions("/Documents/Workspace/notes.md");
    expect(versions).toHaveLength(1);
    expect(versions[0].content).toBe("first draft");

    await fs.undo();
    expect(await fs.readText("/Documents/Workspace/notes.md")).toBe("first draft");
    await fs.undo();
    expect(await fs.get("/Documents/Workspace/notes.md")).toBeUndefined();
  });

  it("moves, copies, stars and restores uploaded files", async () => {
    const fs = new VirtualFileSystem();
    await fs.init();
    const upload = new File([new Uint8Array([0, 1, 2, 3])], "wallpaper.png", { type: "image/png" });
    await fs.importFile("/Pictures", upload);
    expect((await fs.get("/Pictures/wallpaper.png"))?.mimeType).toBe("image/png");

    await fs.move("/Pictures/wallpaper.png", "/Desktop");
    const copiedPath = await fs.copy("/Desktop/wallpaper.png", "/Downloads");
    expect(copiedPath).toBe("/Downloads/wallpaper.png copy");
    expect(await fs.toggleStar(copiedPath)).toBe(true);
    expect((await fs.starred()).map(entry => entry.path)).toContain(copiedPath);
    expect((await fs.readBlob(copiedPath)).size).toBe(4);

    await fs.remove("/Desktop/wallpaper.png");
    expect(await fs.get("/Desktop/wallpaper.png")).toBeUndefined();
    expect(await fs.undo()).toBe(true);
    expect(await fs.get("/Desktop/wallpaper.png")).toBeDefined();
  });
});
