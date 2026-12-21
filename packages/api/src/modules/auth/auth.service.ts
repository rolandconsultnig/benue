import {
  Injectable,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../prisma.service';
import type { AuthSession, AuthUser } from '@cewers/shared';
import type { Role } from '@cewers/shared';
import { ChangePasswordDto, LoginDto, RegisterDto, RefreshDto } from './dto/auth.dto';
import { normalizePhone, getPhoneVariants } from '../../common/utils/phone';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthSession> {
    const normalizedPhone = normalizePhone(dto.phone);
    const variants = getPhoneVariants(dto.phone);
    const existing = await this.prisma.user.findFirst({ where: { phone: { in: variants } } });
    if (existing) throw new ConflictException('A user with this phone number already exists');

    const passwordHash = await bcrypt.hash(dto.password.trim(), 12);
    const user = await this.prisma.user.create({
      data: {
        phone: normalizedPhone,
        name: dto.name.trim(),
        passwordHash,
        role: 'CITIZEN' as Role,
        agency: null,
        lgaId: dto.lgaId || null,
        isActive: true,
        mustChangePassword: false,
      },
    });
    return this.issueSession(user);
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const username = dto.username?.trim().toLowerCase();
    const rawPhone = dto.phone?.trim() || '';
    if (!username && !rawPhone) throw new UnauthorizedException('Invalid credentials');

    const user = username
      ? await this.prisma.user.findUnique({ where: { username } })
      : await this.prisma.user.findFirst({ where: { phone: { in: getPhoneVariants(rawPhone) } } });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(dto.password?.trim() || '', user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    if (!username && user.role !== 'CITIZEN') {
      throw new UnauthorizedException('Operator accounts must sign in with a username');
    }
    if (!user.isActive) throw new UnauthorizedException('Account is deactivated');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.issueSession(user);
  }

  async refresh(dto: RefreshDto): Promise<AuthSession> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: this.hashRefreshToken(dto.refreshToken) },
      include: { user: true },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }

    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return this.issueSession(stored.user);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { token: this.hashRefreshToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<AuthSession> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw new UnauthorizedException('Account inactive or not found');
    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Current password is incorrect');
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException('Choose a different new password');

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash, mustChangePassword: false } }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return this.issueSession({ ...user, passwordHash, mustChangePassword: false });
  }

  private async issueSession(user: any): Promise<AuthSession> {
    const accessTtl = this.config.get<string>('JWT_ACCESS_TTL', '15m');
    const refreshDays = parseInt(this.config.get<string>('JWT_REFRESH_TTL', '7d').replace(/\D/g, ''), 10) || 7;
    const payload = { sub: user.id, phone: user.phone, username: user.username, role: user.role };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.get<string>('JWT_ACCESS_SECRET'),
      expiresIn: accessTtl,
    });

    // Only a SHA-256 digest is persisted. A database read cannot be used to
    // replay a refresh token; rotation still revokes the previous digest.
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
    await this.prisma.refreshToken.create({
      data: { token: this.hashRefreshToken(refreshToken), userId: user.id, expiresAt },
    });

    const authUser: AuthUser = {
      id: user.id,
      phone: user.phone,
      username: user.username,
      name: user.name,
      role: user.role as Role,
      agency: user.agency,
      lgaId: user.lgaId,
      avatarUrl: user.avatarUrl,
      mustChangePassword: user.mustChangePassword,
    };
    return { accessToken, refreshToken, expiresIn: this.ttlToSeconds(accessTtl), user: authUser };
  }

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private ttlToSeconds(ttl: string): number {
    const m = ttl.match(/^(\d+)([smhd])$/);
    if (!m) return 900;
    const n = parseInt(m[1], 10);
    const unit = m[2];
    return n * { s: 1, m: 60, h: 3600, d: 86400 }[unit];
  }
}
