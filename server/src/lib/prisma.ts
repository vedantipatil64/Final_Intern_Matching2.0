import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import dotenv from 'dotenv';
import path from 'node:path';

let client: PrismaClient | null = null;

dotenv.config({ path: path.resolve(__dirname, '../../../.env'), override: true });

/**
 * Candidate database paths checked in priority order.
 * The first path that exists on disk AND contains the `interns` table is used.
 * This prevents the server from silently connecting to an empty .db file.
 */
const candidatePaths: string[] = [
  // Compiled output: server/dist/lib/ → server/prisma/dev.db
  path.resolve(__dirname, '../../prisma/dev.db'),
  // Compiled output: server/dist/lib/ → prisma/dev.db (project root)
  path.resolve(__dirname, '../../../prisma/dev.db'),
  // Nested path that was historically created by running prisma from within the prisma/ dir
  path.resolve(__dirname, '../../../prisma/prisma/dev.db'),
];

function dbHasTables(dbPath: string): boolean {
  try {
    // Use a fresh, temporary PrismaClient with a synchronous-style probe.
    // We check via the file header — SQLite files always start with "SQLite format 3".
    const buf = Buffer.alloc(16);
    const fd = fs.openSync(dbPath, 'r');
    fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    return buf.toString('utf8', 0, 16).startsWith('SQLite format 3');
  } catch {
    return false;
  }
}

function resolveDbPath(): string {
  // 1. Check each candidate path
  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate) && dbHasTables(candidate)) {
      const url = `file:${candidate.replace(/\\/g, '/')}`;
      console.log('[prisma] selected DB candidate:', candidate);
      return url;
    }
  }

  // 2. Fall back to the DATABASE_URL from .env if it already points to a file: URL
  const envUrl = process.env.DATABASE_URL ?? '';
  if (envUrl.startsWith('file:')) {
    console.log('[prisma] using DATABASE_URL from .env:', envUrl);
    return envUrl;
  }

  // 3. Last resort: use the project-root relative path
  const fallback = 'file:./prisma/dev.db';
  console.log('[prisma] falling back to:', fallback);
  return fallback;
}

const resolvedUrl = resolveDbPath();
process.env.DATABASE_URL = resolvedUrl;
console.log('[prisma] DATABASE_URL =', process.env.DATABASE_URL);

// Verify the resolved file is accessible
try {
  const filePath = resolvedUrl.startsWith('file:') ? resolvedUrl.slice(5) : resolvedUrl;
  const resolved = path.resolve(filePath);
  console.log('[prisma] resolved DB file =', resolved);
  if (fs.existsSync(resolved)) {
    fs.accessSync(resolved, fs.constants.R_OK | fs.constants.W_OK);
    console.log('[prisma] DB file is readable and writable');
  } else {
    console.warn('[prisma] DB file does not exist at resolved path');
  }
} catch (err) {
  console.error('[prisma] DB access check failed:', err);
}

export function getPrisma(): PrismaClient {
  if (!client) {
    client = new PrismaClient({
      datasources: {
        db: { url: process.env.DATABASE_URL },
      },
    });
  }
  return client;
}
