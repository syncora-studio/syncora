#!/usr/bin/env node
// Encrypts / decrypts the browser-extension source bundle.
// The public repository stores only the encrypted blob (extension/source.enc).
// CI decrypts it with the EXT_SOURCE_KEY secret, then builds the obfuscated zip.
//
// Usage:
//   node tools/extension_source_crypto.mjs keygen
//   node tools/extension_source_crypto.mjs pack   [srcDir] [outFile]
//   node tools/extension_source_crypto.mjs unpack [inFile] [outDir]

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_ENC = path.join(ROOT, "extension", "source.enc");
const KEY_FILE = path.join(ROOT, ".syncora-ext-key");
const BUNDLE_FILES = ["manifest.json", "popup.html", "popup.css", "popup.js", "background.js", "content.js", "README.md"];

export function loadKey() {
  const fromEnv = String(process.env.EXT_SOURCE_KEY || "").trim();
  const raw = fromEnv || (fs.existsSync(KEY_FILE) ? fs.readFileSync(KEY_FILE, "utf8").trim() : "");
  if (!raw) throw new Error("EXT_SOURCE_KEY is missing (set the secret or .syncora-ext-key).");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("EXT_SOURCE_KEY must be a base64-encoded 32-byte key.");
  return key;
}

export function encryptBundle(files, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plain = Buffer.from(JSON.stringify({ v: 1, files }), "utf8");
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    alg: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: data.toString("base64"),
  }) + "\n";
}

export function decryptBundle(text, key) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Encrypted extension source is corrupted (not JSON).");
  }
  if (parsed?.v !== 1 || !parsed.iv || !parsed.tag || !parsed.data) {
    throw new Error("Encrypted extension source has an unsupported format.");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(parsed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(parsed.data, "base64")), decipher.final()]);
  const obj = JSON.parse(plain.toString("utf8"));
  if (!obj || typeof obj.files !== "object") throw new Error("Encrypted extension source has no files.");
  return obj.files;
}

export function pack(srcDir, outFile) {
  const files = {};
  for (const rel of BUNDLE_FILES) {
    const full = path.join(srcDir, rel);
    if (!fs.existsSync(full)) continue;
    files[rel] = fs.readFileSync(full, "utf8");
  }
  if (!files["manifest.json"]) throw new Error(`No extension source found in ${srcDir}`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, encryptBundle(files, loadKey()), "utf8");
  return Object.keys(files);
}

export function unpackToDir(inFile, outDir) {
  const files = decryptBundle(fs.readFileSync(inFile, "utf8"), loadKey());
  fs.mkdirSync(outDir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const dest = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, "utf8");
  }
  return Object.keys(files);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const [cmd, a1, a2] = process.argv.slice(2);
  if (cmd === "keygen") {
    console.log(crypto.randomBytes(32).toString("base64"));
  } else if (cmd === "pack") {
    const files = pack(path.resolve(a1 || path.join(ROOT, "browser-extension")), path.resolve(a2 || DEFAULT_ENC));
    console.log(`Encrypted ${files.length} file(s) into ${path.relative(ROOT, path.resolve(a2 || DEFAULT_ENC))}`);
  } else if (cmd === "unpack") {
    const files = unpackToDir(path.resolve(a1 || DEFAULT_ENC), path.resolve(a2 || path.join(ROOT, "browser-extension")));
    console.log(`Decrypted ${files.length} file(s)`);
  } else {
    console.error("Usage: extension_source_crypto.mjs <keygen|pack|unpack> [args]");
    process.exit(1);
  }
}
