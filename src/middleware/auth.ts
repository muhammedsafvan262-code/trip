import type { NextFunction, Request, Response } from 'express';
import { verifySessionJwt } from '../lib/auth-crypto.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { findUserById, upsertFirebaseUser } from '../db/queries.ts';

export interface AuthenticatedUser {
  id: number;
  email: string;
  fullName: string;
  defaultCurrency: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
    return;
  }

  // 1. Check server-signed TripMate JWT (email/password sessions)
  const jwtPayload = verifySessionJwt(token);
  if (jwtPayload) {
    try {
      const dbUser = await findUserById(jwtPayload.sub);
      if (!dbUser) {
        res.status(401).json({ error: 'Unauthorized: Account no longer exists.' });
        return;
      }
      req.authUser = {
        id: dbUser.id,
        email: dbUser.email,
        fullName: dbUser.fullName,
        defaultCurrency: dbUser.defaultCurrency,
      };
      next();
      return;
    } catch (err) {
      console.error('Auth lookup error:', err);
      res.status(500).json({ error: 'Authentication verification failed.' });
      return;
    }
  }

  // 2. Fallback to Firebase Admin ID token verification (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase().trim();
    if (!email) {
      res.status(401).json({ error: 'Unauthorized: Google account lacks a verified email.' });
      return;
    }
    const fullName = decoded.name?.trim() || email.split('@')[0] || 'Traveller';
    const dbUser = await upsertFirebaseUser(decoded.uid, email, fullName);
    req.authUser = {
      id: dbUser.id,
      email: dbUser.email,
      fullName: dbUser.fullName,
      defaultCurrency: dbUser.defaultCurrency,
    };
    next();
    return;
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
    return;
  }
};
