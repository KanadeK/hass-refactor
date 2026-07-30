import path from "node:path";

export function toPosix(relativePath) {
  return relativePath.split(path.sep).join("/");
}

export function isWithin(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

export function assertSeparateRoots(source, target) {
  const sourceResolved = path.resolve(source);
  const targetResolved = path.resolve(target);
  if (sourceResolved === targetResolved) {
    throw new Error("Source and target directories must be different.");
  }
  if (isWithin(sourceResolved, targetResolved) || isWithin(targetResolved, sourceResolved)) {
    throw new Error("Source and target directories cannot contain one another.");
  }
}
