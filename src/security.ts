import { timingSafeEqual } from "node:crypto";
import path from "node:path";

export function isAuthorized(header: string | undefined, expected: string | undefined): boolean {
  if (!expected || expected.length < 32 || !header?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const wanted = Buffer.from(expected);
  return supplied.length === wanted.length && timingSafeEqual(supplied, wanted);
}

export function safeFilmName(value: string): string {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new Error("Invalid film name. Use 1-64 letters, numbers, underscores or hyphens.");
  }
  return value;
}

export function safeFrame(value: string): string {
  if (!/^f[0-9]{1,9}$/.test(value)) throw new Error("Frame must look like f90.");
  return value;
}

export function safeTargetPath(value: string): string {
  const normalized = value.replaceAll("\\", "/");
  if (!/^target\/[a-zA-Z0-9._/-]{1,180}$/.test(normalized) ||
      normalized.split("/").some(part => part === ".." || part === "." || part === "")) {
    throw new Error("Output path must be a simple relative path inside Bloodshot's target/ directory.");
  }
  return normalized;
}

export function resolveTargetPath(root: string, relative: string): string {
  const full = path.resolve(root, relative);
  const targetRoot = path.resolve(root, "target") + path.sep;
  if (!full.startsWith(targetRoot)) throw new Error("Output path escaped target/.");
  return full;
}
