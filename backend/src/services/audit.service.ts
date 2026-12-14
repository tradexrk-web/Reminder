import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

interface AuditEntry {
  userId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Prisma.InputJsonValue;
  ipAddress?: string;
}

export async function recordAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: entry.userId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        details: entry.details ?? Prisma.JsonNull,
        ipAddress: entry.ipAddress,
      },
    });
  } catch (error) {
    // Audit logging should not break primary business flows
    console.error("Failed to record audit log:", (error as Error).message);
  }
}
