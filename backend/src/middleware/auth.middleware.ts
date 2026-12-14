import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { RoleName } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { sendError } from "../utils/apiResponse";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: RoleName;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface JwtPayload {
  userId: string;
  role: RoleName;
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return sendError(res, "Authentication required", 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return sendError(res, "Authentication token missing", 401);
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      return sendError(res, "User account is inactive or not found", 401);
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role.name,
      timezone: user.timezone,
      dateFormat: user.dateFormat,
      timeFormat: user.timeFormat,
    };

    return next();
  } catch {
    return sendError(res, "Invalid or expired authentication token", 401);
  }
}

export function authorize(...allowedRoles: RoleName[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, "Authentication required", 401);
    }
    if (!allowedRoles.includes(req.user.role)) {
      return sendError(
        res,
        "You do not have permission to perform this action",
        403
      );
    }
    return next();
  };
}
