import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config/env';

export interface JwtTokenPayload {
  userId?: number;
  id?: number;
  email?: string;
}

export class JwtService {
  private static get secret(): string {
    return config.jwtSecret;
  }

  static generateToken(
    payload: JwtTokenPayload & Record<string, unknown>,
    expiresIn: string = config.jwtExpiresIn
  ): string {
    const options: SignOptions = {
      expiresIn: expiresIn as SignOptions['expiresIn'],
    };
    return jwt.sign(payload, this.secret, options);
  }

  static verifyToken<T extends object = JwtTokenPayload>(token: string): T {
    return jwt.verify(token, this.secret) as T;
  }
}
